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
- keywords: các CHUỖI CON xuất hiện trong TÊN miền. Dịch chủ đề thành nhiều từ khoá tiếng Anh/Việt không dấu. Ví dụ "tài chính/ngân hàng" → ["bank","pay","tien","vay","fin","money","credit","loan"]; "bất động sản" → ["land","nha","dat","home","real","bds"]; "giáo dục" → ["edu","hoc","school","study"]. Để [] nếu không nói chủ đề.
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
- brandability: 0-100, độ dễ nhớ/gõ/làm thương hiệu (ngắn, dễ đọc, có nghĩa → cao).
- industries: 1-3 ngành phù hợp nhất (tiếng Việt).
- valueEstimate: ước tính giá trị bán lại ở thị trường VN (vd "Thấp – dưới 5 triệu", "Trung bình – 5-30 triệu", "Cao – trên 50 triệu"). Thực tế, không thổi phồng.
- verdict: 1-2 câu kết luận có nên ôm không và vì sao.
- worthBuying: true nếu đáng đăng ký để bán lại/đầu tư.
Ngắn gọn, thẳng thắn, dựa trên thực tế thị trường .vn.`;

export async function analyzeDomain(domain: string, score?: number): Promise<DomainAnalysis> {
  const ctx = score != null ? ` (điểm heuristic hiện tại: ${score}/100)` : '';
  const msg = await client().messages.create({
    model: ANALYSIS_MODEL,
    max_tokens: 700,
    system: ANALYSIS_SYS,
    output_config: { format: { type: 'json_schema', schema: ANALYSIS_SCHEMA } },
    messages: [{ role: 'user', content: `Phân tích tên miền: ${domain}${ctx}` }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  return firstJson(msg) as DomainAnalysis;
}
