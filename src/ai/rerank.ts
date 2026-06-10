import { and, desc, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains, scores } from '../db/schema';
import { analyzeBatch, ANALYSIS_MODEL } from '../lib/ai';
import { saveAnalysis } from '../db/analysis';
import { CITY_TLDS } from '../core/tlds';

const BATCH = 12; // phân tích đầy đủ → lô nhỏ cho chất lượng

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/**
 * Phân tích đầy đủ tập domain → LƯU cache `domain_analysis` + cập nhật
 * `scores.ai_brandability` (để feed rerank + user khỏi chạy lại). Trả số đã chấm.
 */
export async function rerankNames(names: string[]): Promise<number> {
  if (!names.length || !process.env.ANTHROPIC_API_KEY) return 0;
  const db = getDb();
  let n = 0;
  for (const c of chunk(names, BATCH)) {
    const map = await analyzeBatch(c);
    for (const name of c) {
      const a = map.get(name);
      if (!a) continue;
      await saveAnalysis(name, a, ANALYSIS_MODEL).catch(() => {}); // cache phân tích đầy đủ
      await db.update(scores).set({ aiBrandability: a.brandability }).where(eq(scores.name, name));
      n += 1;
    }
  }
  return n;
}

const baseConds = () => [
  eq(domains.status, 'freed' as const),
  eq(scores.isAbbr, false),
  notInArray(domains.tldType, CITY_TLDS),
];

async function topNames(limit: number, extra: ReturnType<typeof baseConds>[number][]): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ name: domains.name })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...baseConds(), ...extra))
    .orderBy(desc(scores.score))
    .limit(limit);
  return rows.map((r) => r.name);
}

/** Top `limit` theo heuristic; `withinNames` giới hạn trong 1 tập (vd domain của 1 poll). */
export async function rerankTop(limit: number, withinNames?: string[]): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) return 0;
  const extra = withinNames?.length ? [inArray(domains.name, withinNames)] : [];
  return rerankNames(await topNames(limit, extra));
}

/** Top `limit` domain giải phóng HÔM NAY (giờ VN) theo điểm. */
export async function rerankToday(limit: number): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) return 0;
  const today = sql`${domains.freedAt} >= date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'`;
  return rerankNames(await topNames(limit, [today]));
}

/** Top `limit` domain ĐÃ có điểm heuristic nhưng CHƯA chấm AI. */
export async function rerankUnscored(limit: number): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) return 0;
  return rerankNames(await topNames(limit, [isNull(scores.aiBrandability)]));
}
