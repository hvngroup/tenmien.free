/**
 * AI features cho tenmienfree.vn (Anthropic SDK). SERVER-ONLY (ANTHROPIC_API_KEY trong env).
 *  - parseFilter: NL tiếng Việt → bộ lọc có cấu trúc (Haiku 4.5, rẻ/nhanh).
 *  - analyzeDomain: phân tích 1 domain + chấm brandability (Sonnet 4.6).
 * Structured output qua output_config.format (json_schema) → parse text block.
 */
import Anthropic from '@anthropic-ai/sdk';

const g = globalThis as unknown as { __anthropic?: Anthropic };
function client(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY chưa set');
  if (!g.__anthropic) g.__anthropic = new Anthropic();
  return g.__anthropic;
}

/** Lấy JSON từ block text đầu tiên (output_config.format đảm bảo là JSON hợp lệ). */
function firstJson(msg: Anthropic.Message): any {
  const block = msg.content.find((b) => b.type === 'text');
  if (!block || block.type !== 'text') throw new Error('AI không trả text');
  return JSON.parse(block.text);
}

// ---------- 1. NL → bộ lọc ----------
export interface ParsedFilter {
  tld: string[];
  keywords: string[];
  minLen: number | null;
  maxLen: number | null;
  minScore: number | null;
  minAge: number | null;
  maxAge: number | null;
  sort: 'score' | 'age' | 'newest' | null;
}

const FILTER_SCHEMA = {
  type: 'object',
  properties: {
    tld: { type: 'array', items: { type: 'string' } },
    keywords: { type: 'array', items: { type: 'string' } },
    minLen: { type: ['integer', 'null'] },
    maxLen: { type: ['integer', 'null'] },
    minScore: { type: ['integer', 'null'] },
    minAge: { type: ['integer', 'null'] },
    maxAge: { type: ['integer', 'null'] },
    sort: { type: ['string', 'null'] }, // 'score' | 'age' | 'newest' | null — coerce sau
  },
  required: ['tld', 'keywords', 'minLen', 'maxLen', 'minScore', 'minAge', 'maxAge', 'sort'],
  additionalProperties: false,
} as const;

const FILTER_SYS = `Bạn chuyển mô tả tiếng Việt/Anh của domainer thành bộ lọc tên miền .vn cho tenmienfree.vn.

Quy ước:
- tld: danh sách đuôi muốn lọc, chọn từ: vn, com.vn, net.vn, org.vn, edu.vn, gov.vn, biz.vn, info.vn, pro.vn, name.vn, id.vn, io.vn, ai.vn. KHÔNG dùng đuôi theo tỉnh/thành (hanoi.vn, danang.vn…). Để [] nếu không nói rõ.
- keywords: các CHUỖI CON (mỗi từ ≥3 KÝ TỰ — TUYỆT ĐỐI không dùng 1-2 ký tự như "y","vn","ai") thường có trong TÊN miền của chủ đề. Ưu tiên từ tiếng Việt KHÔNG DẤU + tiếng Anh phổ biến. Ví dụ:
  "tài chính/ngân hàng" → ["bank","pay","tien","vay","fin","money","credit","loan"];
  "bất động sản" → ["land","nha","dat","home","real","bds"];
  "y dược/sức khỏe" → ["duoc","thuoc","yte","yduoc","health","medical","pharma","clinic","benhvien","nhathuoc","care","med"];
  "giáo dục" → ["edu","hoc","school","study"].
  Để [] nếu không nói chủ đề.
- minLen/maxLen: độ dài tên (không tính đuôi). "ngắn" thường maxLen 5-6. null nếu không nói.
- minScore: điểm chất lượng 0-100. "điểm cao/giá trị" → 70. "khá" → 50. null nếu không nói.
- minAge/maxAge: tuổi đời (năm). "tuổi cao/lâu năm" → minAge 8. null nếu không nói.
- sort: "score" (giá trị), "age" (tuổi), "newest" (mới). null nếu không nói.

Chỉ suy ra từ những gì người dùng NÓI. Không bịa ràng buộc.`;

export async function parseFilter(query: string): Promise<ParsedFilter> {
  const msg = await client().messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 400,
    system: FILTER_SYS,
    output_config: { format: { type: 'json_schema', schema: FILTER_SCHEMA } },
    messages: [{ role: 'user', content: query }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  const f = firstJson(msg) as ParsedFilter;
  // coerce sort về tập hợp lệ
  if (f.sort !== 'age' && f.sort !== 'newest' && f.sort !== 'score') f.sort = null;
  return f;
}

// ---------- 2. Phân tích domain + brandability ----------
export const ANALYSIS_MODEL = 'claude-sonnet-4-6';
/** Model cho phân tích ON-DEMAND (bấm ✦ AI): Haiku nhanh hơn ~30%, chất lượng tương đương. */
export const ONDEMAND_MODEL = 'claude-haiku-4-5';

/**
 * Rubric brandability CHUNG cho cả phân tích lẻ lẫn batch — MỐC NEO rõ ràng giúp
 * điểm nhất quán giữa các lần chạy (và đỡ lệch nếu đổi model).
 */
const BRANDABILITY_RUBRIC = `Thang BRANDABILITY 0-100 cho tên miền .vn (góc nhìn domainer VN). Chấm theo MỐC NEO:
- 90-100: 1 từ đơn nghĩa rõ, RẤT ngắn (≤6 ký tự), đuôi .vn — cực dễ làm thương hiệu (vd vang.vn, xe.vn, nhadat.vn).
- 75-89: ghép 2 từ nghĩa rõ hoặc từ tiếng Anh đẹp, dễ đọc/nhớ, hợp ngành có tiền (vd tinbank, muaban, foodbank).
- 60-74: có nghĩa, đọc được, nhưng dài hơn / đuôi phụ (.com.vn, .io.vn) / hơi chung chung.
- 40-59: nghĩa mờ, ghép gượng, dài, hơi khó nhớ.
- 20-39: gần như vô nghĩa hoặc khó đọc.
- 0-19: viết tắt / chuỗi rác.
Tiêu chí: ngắn, dễ đọc/gõ/nhớ, có nghĩa (Việt không dấu hoặc Anh), gợi thương hiệu, đuôi (.vn > .com.vn > đuôi lạ).`;

export interface DomainAnalysis {
  meaning: string;
  brandability: number; // 0-100
  industries: string[];
  valueEstimate: string;
  verdict: string;
  worthBuying: boolean;
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    meaning: { type: 'string' },
    brandability: { type: 'integer' },
    industries: { type: 'array', items: { type: 'string' } },
    valueEstimate: { type: 'string' },
    verdict: { type: 'string' },
    worthBuying: { type: 'boolean' },
  },
  required: ['meaning', 'brandability', 'industries', 'valueEstimate', 'verdict', 'worthBuying'],
  additionalProperties: false,
} as const;

const ANALYSIS_SYS = `Bạn là chuyên gia định giá tên miền .vn, tư vấn cho domainer Việt Nam. Phân tích 1 tên miền vừa được giải phóng và trả JSON:
- meaning: ý nghĩa/cách đọc tên miền (tiếng Việt, 1-2 câu). Nhận ra từ tiếng Việt không dấu, viết tắt, thương hiệu, từ tiếng Anh.
- brandability: chấm ĐÚNG theo RUBRIC bên dưới (bám sát mốc neo, không tự ý lệch thang).
- industries: 1-3 ngành phù hợp nhất (tiếng Việt).
- valueEstimate: ước tính giá trị bán lại ở thị trường VN (vd "Thấp – dưới 5 triệu", "Trung bình – 5-30 triệu", "Cao – trên 50 triệu"). Thực tế, không thổi phồng.
- verdict: 1-2 câu kết luận có nên ôm không và vì sao.
- worthBuying: true nếu đáng đăng ký để bán lại/đầu tư.
Ngắn gọn, thẳng thắn, dựa trên thực tế thị trường .vn.

${BRANDABILITY_RUBRIC}`;

// ---------- 3. Phân tích ĐẦY ĐỦ hàng loạt (rerank + cache luôn) ----------
// CÙNG model + rubric với phân tích lẻ. Trả full analysis MỖI domain → lưu cache
// domain_analysis luôn để user bấm ✦ AI là có sẵn, không gọi lại API.
export const BRAND_MODEL = ANALYSIS_MODEL;

const ANALYZE_BATCH_SCHEMA = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          meaning: { type: 'string' },
          brandability: { type: 'integer' },
          industries: { type: 'array', items: { type: 'string' } },
          valueEstimate: { type: 'string' },
          verdict: { type: 'string' },
          worthBuying: { type: 'boolean' },
        },
        required: ['index', 'meaning', 'brandability', 'industries', 'valueEstimate', 'verdict', 'worthBuying'],
        additionalProperties: false,
      },
    },
  },
  required: ['results'],
  additionalProperties: false,
} as const;

const BATCH_ANALYSIS_SYS = `Bạn là chuyên gia định giá tên miền .vn. Với MỖI tên miền trong danh sách (theo index), trả phân tích đầy đủ:
- meaning: ý nghĩa/cách đọc (1-2 câu, tiếng Việt).
- brandability: theo RUBRIC bên dưới.
- industries: 1-3 ngành phù hợp.
- valueEstimate: ước tính giá bán lại VN (vd "Trung bình – 5-30 triệu"), thực tế không thổi phồng.
- verdict: 1 câu kết luận có nên ôm không.
- worthBuying: true nếu đáng đăng ký đầu tư.
Ngắn gọn, thẳng thắn.

${BRANDABILITY_RUBRIC}`;

/** Phân tích ĐẦY ĐỦ 1 lô domain trong 1 call. Map theo INDEX. Trả Map name→DomainAnalysis. */
export async function analyzeBatch(domains: string[]): Promise<Map<string, DomainAnalysis>> {
  const map = new Map<string, DomainAnalysis>();
  if (domains.length === 0) return map;
  const list = domains.map((d, i) => `${i + 1}. ${d}`).join('\n');
  const msg = await client().messages.create({
    model: BRAND_MODEL,
    max_tokens: 8000,
    system: BATCH_ANALYSIS_SYS,
    output_config: { format: { type: 'json_schema', schema: ANALYZE_BATCH_SCHEMA } },
    messages: [{ role: 'user', content: `Phân tích từng tên miền (trả về theo index):\n${list}` }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  const out = firstJson(msg) as { results: ({ index: number } & DomainAnalysis)[] };
  for (const r of out.results) {
    const d = domains[r.index - 1];
    if (!d) continue;
    map.set(d, {
      meaning: r.meaning,
      brandability: Math.max(0, Math.min(100, Math.round(r.brandability))),
      industries: r.industries,
      valueEstimate: r.valueEstimate,
      verdict: r.verdict,
      worthBuying: r.worthBuying,
    });
  }
  return map;
}

// ---------- 4. Gợi ý tên miền từ từ khoá ----------
export interface DomainIdea {
  sld: string;
  why: string;
}

const SUGGEST_SCHEMA = {
  type: 'object',
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { sld: { type: 'string' }, why: { type: 'string' } },
        required: ['sld', 'why'],
        additionalProperties: false,
      },
    },
  },
  required: ['ideas'],
  additionalProperties: false,
} as const;

const SUGGEST_SYS = `Bạn gợi ý TÊN miền .vn cho doanh nghiệp/dự án Việt dựa trên từ khoá hoặc ý tưởng người dùng nhập (có thể có dấu, nhiều từ).

Trả 8 ý tưởng TÊN (sld, KHÔNG có đuôi), mỗi tên:
- chỉ gồm a-z và 0-9 (KHÔNG dấu, KHÔNG khoảng trắng, hạn chế gạch ngang), dài 4-18 ký tự.
- ngắn, dễ đọc/gõ/nhớ, gợi thương hiệu, liên quan tới từ khoá. Dùng tiếng Việt KHÔNG DẤU và/hoặc tiếng Anh phổ biến.
- ĐA DẠNG: 1-2 cái sát nghĩa (ghép thẳng từ khoá), còn lại sáng tạo — rút gọn, ghép từ, thêm tiền/hậu tố ngành (vd express, ship, viet, pro, hub, 24h, plus), hoán vị.
- KHÔNG trả lại y hệt nguyên cụm từ khoá cho mọi ý.
why: 1 câu RẤT ngắn (tiếng Việt) vì sao tên này hay.

Ví dụ "vận chuyển đà nẵng" → vanchuyendn, shipdanang, dnexpress, giaohangdn, vanchuyen247, dnship, tocdodanang, hangveidn.`;

/** Gợi ý 8 tên miền .vn brandable từ 1 từ khoá/ý tưởng (Haiku, rẻ/nhanh). */
export async function suggestDomains(keyword: string): Promise<DomainIdea[]> {
  const msg = await client().messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 900,
    system: SUGGEST_SYS,
    output_config: { format: { type: 'json_schema', schema: SUGGEST_SCHEMA } },
    messages: [{ role: 'user', content: `Từ khoá/ý tưởng: ${keyword}` }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  const out = firstJson(msg) as { ideas: DomainIdea[] };
  const seen = new Set<string>();
  return out.ideas
    .map((i) => ({ sld: (i.sld || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30), why: i.why }))
    .filter((i) => i.sld.length >= 3 && !seen.has(i.sld) && seen.add(i.sld))
    .slice(0, 8);
}

export async function analyzeDomain(
  domain: string,
  score?: number,
  opts?: { model?: string; effort?: 'low' | 'medium' | 'high' },
): Promise<DomainAnalysis> {
  const ctx = score != null ? ` (điểm heuristic hiện tại: ${score}/100)` : '';
  const output_config: Record<string, unknown> = {
    format: { type: 'json_schema', schema: ANALYSIS_SCHEMA },
  };
  if (opts?.effort) output_config.effort = opts.effort;
  const msg = await client().messages.create({
    model: opts?.model ?? ANALYSIS_MODEL,
    max_tokens: 700,
    system: ANALYSIS_SYS,
    output_config,
    messages: [{ role: 'user', content: `Phân tích tên miền: ${domain}${ctx}` }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  return firstJson(msg) as DomainAnalysis;
}
