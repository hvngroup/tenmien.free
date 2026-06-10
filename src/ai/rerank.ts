import { and, desc, eq, inArray, notInArray } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains, scores } from '../db/schema';
import { brandabilityBatch } from '../lib/ai';
import { CITY_TLDS } from '../core/tlds';

const BATCH = 25;

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/** Chấm brandability cho tập domain (theo tên) → lưu scores.ai_brandability. Trả số đã chấm. */
export async function rerankNames(names: string[]): Promise<number> {
  if (!names.length || !process.env.ANTHROPIC_API_KEY) return 0;
  const db = getDb();
  let n = 0;
  for (const c of chunk(names, BATCH)) {
    const map = await brandabilityBatch(c);
    for (const name of c) {
      const b = map.get(name);
      if (b == null) continue;
      await db.update(scores).set({ aiBrandability: b }).where(eq(scores.name, name));
      n += 1;
    }
  }
  return n;
}

/**
 * Rerank top `limit` domain theo điểm heuristic (loại viết tắt + đuôi tỉnh).
 * `withinNames` (tuỳ chọn) giới hạn trong tập tên — vd top 200 của 1 lần poll.
 */
export async function rerankTop(limit: number, withinNames?: string[]): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) return 0;
  const db = getDb();
  const conds = [
    eq(domains.status, 'freed' as const),
    eq(scores.isAbbr, false),
    notInArray(domains.tldType, CITY_TLDS),
  ];
  if (withinNames?.length) conds.push(inArray(domains.name, withinNames));
  const top = await db
    .select({ name: domains.name })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...conds))
    .orderBy(desc(scores.score))
    .limit(limit);
  return rerankNames(top.map((t) => t.name));
}
