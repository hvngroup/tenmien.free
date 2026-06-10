/**
 * Lấy TOP N domain (theo điểm heuristic, đã loại viết tắt + đuôi tỉnh) → AI chấm
 * brandability theo lô → lưu scores.ai_brandability → feed tự rerank (sort mặc định
 * dùng coalesce(ai_brandability, score)).
 * Chạy: bun scripts/rerank.ts [N]   (mặc định 200; DATABASE_URL + ANTHROPIC_API_KEY từ .env.local)
 */
import { and, desc, eq, notInArray, sql } from 'drizzle-orm';
import { getDb } from '../src/db/client';
import { domains, scores } from '../src/db/schema';
import { brandabilityBatch } from '../src/lib/ai';
import { CITY_TLDS } from '../src/core/tlds';

const N = Number(process.argv[2]) || 200;
const BATCH = 25;

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

const db = getDb();

// reset điểm AI cũ (rerank lại sạch)
await db.update(scores).set({ aiBrandability: null }).where(sql`${scores.aiBrandability} is not null`);

// top N theo điểm hiện tại, cùng bộ lọc như feed (bỏ viết tắt + đuôi tỉnh)
const top = await db
  .select({ name: domains.name })
  .from(domains)
  .innerJoin(scores, eq(scores.name, domains.name))
  .where(and(eq(domains.status, 'freed' as const), eq(scores.isAbbr, false), notInArray(domains.tldType, CITY_TLDS)))
  .orderBy(desc(scores.score))
  .limit(N);

const names = top.map((t) => t.name);
console.log(`Chấm brandability cho top ${names.length} domain (lô ${BATCH})…`);

let done = 0;
for (const c of chunk(names, BATCH)) {
  const map = await brandabilityBatch(c);
  // cập nhật từng domain trong lô
  for (const name of c) {
    const b = map.get(name);
    if (b == null) continue;
    await db.update(scores).set({ aiBrandability: b }).where(eq(scores.name, name));
  }
  done += c.length;
  console.log(`  ${done}/${names.length} (lô vừa rồi: ${[...map.values()].length} điểm)`);
}

// in top 15 sau rerank
const reranked = await db
  .select({ name: domains.name, score: scores.score, ai: scores.aiBrandability })
  .from(domains)
  .innerJoin(scores, eq(scores.name, domains.name))
  .where(and(eq(domains.status, 'freed' as const), eq(scores.isAbbr, false), notInArray(domains.tldType, CITY_TLDS)))
  .orderBy(desc(sql`coalesce(${scores.aiBrandability}, ${scores.score})`), desc(scores.score))
  .limit(15);

console.log('\nTop 15 sau rerank (AI brandability · heuristic):');
for (const r of reranked) console.log(`  ${r.name.padEnd(22)} AI=${r.ai ?? '-'}  heur=${r.score}`);
process.exit(0);
