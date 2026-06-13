import { spawn } from 'node:child_process';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains, scores } from '../db/schema';
import { saveAnalysis } from '../db/analysis';
import type { DomainAnalysis } from '../lib/ai';

export const BATCH = 15; // full analysis khá dài → lô nhỏ để mỗi `claude -p` xong nhanh
// launchd có PATH tối thiểu → dùng đường dẫn tuyệt đối (which claude = /usr/local/bin/claude).
const CLAUDE_BIN = process.env.CLAUDE_BIN || '/usr/local/bin/claude';
// Sonnet cho chấm hàng loạt: nhanh + nhẹ quota hơn Opus (mặc định CLI), chất lượng vẫn tốt.
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'sonnet';

/**
 * Gọi `claude -p` lấy stdout. QUAN TRỌNG: stdin = 'ignore' (/dev/null) → EOF ngay,
 * nếu để stdin pipe mở thì claude -p TREO chờ input tới timeout.
 */
function runClaude(prompt: string, timeoutMs = 300_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE_BIN, ['-p', '--model', CLAUDE_MODEL, prompt], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`claude -p timeout ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      code === 0 ? resolve(out) : reject(new Error(err.slice(0, 200) || `claude -p exit ${code}`));
    });
  });
}
export const MODEL_LABEL = 'claude-code'; // chấm bằng Claude Code subscription (không tốn API)

const RUBRIC = `Thang BRANDABILITY 0-100 cho tên miền .vn (góc domainer VN), bám MỐC NEO:
- 90-100: 1 từ đơn nghĩa rõ, RẤT ngắn (≤6), .vn (vd vang.vn, nhadat.vn).
- 75-89: ghép 2 từ nghĩa rõ / từ Anh đẹp, dễ đọc-nhớ, ngành có tiền (tinbank, muaban).
- 60-74: có nghĩa, đọc được, dài hơn / đuôi phụ (.com.vn) / hơi chung chung.
- 40-59: nghĩa mờ, ghép gượng, dài, khó nhớ.
- 20-39: gần vô nghĩa / khó đọc.  0-19: viết tắt / rác.
Cảnh giác tên dính thương hiệu lớn (VNPay, Vingroup, Đất Xanh…) → hạ điểm + ghi rủi ro.`;

export interface UnscoredRow {
  name: string;
  label: string;
  tldType: string;
  length: number;
  ageYears: number;
  score: number;
}

/**
 * Domain `.vn` GỐC chưa chấm AI — cao điểm trước. CHỈ `.vn` (tldType='vn') — đuôi giá
 * trị cao nhất, đáng tốn quota subscription; .com.vn/.io.vn/... + đuôi tỉnh chỉ dùng
 * heuristic trên feed.
 * window='48h' (mặc định, tick hằng ngày): freed 48h gần nhất — .vn về SAU giờ chạy
 * vẫn được lần sau vớt (A3). window='all' (backfill): mọi .vn tồn đọng, không giới
 * hạn thời gian. `limit` là trần an toàn.
 */
export type RerankWindow = '48h' | 'all';

export async function topUnscored(limit: number, window: RerankWindow = '48h'): Promise<UnscoredRow[]> {
  const db = getDb();
  const conds = [
    eq(domains.status, 'freed' as const),
    eq(scores.isAbbr, false),
    eq(domains.tldType, 'vn'),
    isNull(scores.aiBrandability),
  ];
  if (window === '48h') conds.push(sql`${domains.freedAt} >= now() - interval '48 hours'`);
  return db
    .select({
      name: domains.name,
      label: domains.label,
      tldType: domains.tldType,
      length: domains.length,
      ageYears: domains.ageYears,
      score: scores.score,
    })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...conds))
    .orderBy(desc(scores.score))
    .limit(limit);
}

function buildPrompt(rows: UnscoredRow[]): string {
  const list = rows
    .map((r) => `${r.name} (dài ${r.length}, ${r.ageYears} năm tuổi, đuôi .${r.tldType})`)
    .join('\n');
  return `Bạn là chuyên gia định giá tên miền .vn cho domainer Việt. Chấm TỪNG tên miền dưới đây.

${RUBRIC}

Trả về ĐÚNG MỘT JSON array, KHÔNG markdown, KHÔNG giải thích ngoài JSON. Mỗi phần tử:
{"name": string, "brandability": int 0-100, "meaning": "1-2 câu tiếng Việt", "industries": [1-3 ngành], "valueEstimate": "vd Trung bình – 5-30 triệu", "verdict": "1 câu có nên ôm", "worthBuying": boolean}

Danh sách (${rows.length} tên):
${list}`;
}

/** Gọi Claude Code CLI headless (subscription) chấm 1 lô, trả analysis theo name. */
export async function scoreBatchViaCLI(rows: UnscoredRow[]): Promise<Map<string, DomainAnalysis>> {
  const prompt = buildPrompt(rows);
  const stdout = await runClaude(prompt);
  const m = stdout.match(/\[[\s\S]*\]/); // bóc JSON array (kể cả khi bọc ```json)
  if (!m) throw new Error('CLI không trả JSON array');
  const arr = JSON.parse(m[0]) as ({ name: string } & DomainAnalysis)[];
  const out = new Map<string, DomainAnalysis>();
  for (const a of arr) {
    if (!a?.name) continue;
    out.set(a.name, {
      meaning: String(a.meaning ?? ''),
      brandability: Math.max(0, Math.min(100, Math.round(Number(a.brandability) || 0))),
      industries: Array.isArray(a.industries) ? a.industries.map(String) : [],
      valueEstimate: String(a.valueEstimate ?? ''),
      verdict: String(a.verdict ?? ''),
      worthBuying: !!a.worthBuying,
    });
  }
  return out;
}

/**
 * Chấm top `limit` domain chưa-AI bằng Claude Code CLI (subscription, KHÔNG tốn API).
 * Cần `claude login` trước. Trả số đã chấm. Lỗi (chưa login/CLI thiếu) → trả -1 để caller fallback.
 */
export async function rerankViaClaude(limit: number, window: RerankWindow = '48h'): Promise<number> {
  let rows: UnscoredRow[];
  try {
    rows = await topUnscored(limit, window);
  } catch {
    return 0;
  }
  if (!rows.length) return 0;
  const db = getDb();
  let n = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    try {
      const map = await scoreBatchViaCLI(batch);
      for (const r of batch) {
        const a = map.get(r.name);
        if (!a) continue;
        await saveAnalysis(r.name, a, MODEL_LABEL).catch(() => {});
        await db.update(scores).set({ aiBrandability: a.brandability }).where(eq(scores.name, r.name));
        n += 1;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[rerank-claude] lô @${i} (${batch.length} domain) LỖI:`, msg.slice(0, 240));
      if (i === 0) return -1; // lô đầu fail (vd chưa login) → caller fallback
    }
  }
  return n;
}

// Chạy trực tiếp: bun run src/poller/rerank-claude.ts [limit] [48h|all]
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const limit = process.argv[2] ? Number(process.argv[2]) : 200;
  const window: RerankWindow = process.argv[3] === 'all' ? 'all' : '48h';
  const { closeDb } = await import('../db/client');
  const n = await rerankViaClaude(limit, window);
  console.log(n < 0 ? '[rerank-claude] FAIL — cần `claude login`' : `[rerank-claude] đã chấm ${n} domain (subscription, 0đ API)`);
  await closeDb();
  process.exit(n < 0 ? 1 : 0);
}
