/**
 * Rerank/phân tích AI thủ công (lưu cache + cập nhật brandability):
 *   bun scripts/rerank.ts [N]              top N heuristic (mặc định 200)
 *   bun scripts/rerank.ts today [N]        top N domain giải phóng hôm nay
 *   bun scripts/rerank.ts unscored [N]     top N đã có điểm nhưng chưa chấm AI
 * Cần DATABASE_URL + ANTHROPIC_API_KEY trong .env.local.
 */
import { and, desc, eq, notInArray, sql } from 'drizzle-orm';
import { getDb } from '../src/db/client';
import { domains, scores } from '../src/db/schema';
import { rerankTop, rerankToday, rerankUnscored } from '../src/ai/rerank';
import { CITY_TLDS } from '../src/core/tlds';

const a0 = process.argv[2];
const mode = a0 === 'today' || a0 === 'unscored' ? a0 : 'top';
const N = Number(mode === 'top' ? a0 : process.argv[3]) || (mode === 'unscored' ? 500 : 200);
const db = getDb();

console.log(`Phân tích AI [${mode}] top ${N}…`);
const n =
  mode === 'today' ? await rerankToday(N) : mode === 'unscored' ? await rerankUnscored(N) : await rerankTop(N);
console.log(`Đã chấm + cache ${n} domain.`);

const reranked = await db
  .select({ name: domains.name, score: scores.score, ai: scores.aiBrandability })
  .from(domains)
  .innerJoin(scores, eq(scores.name, domains.name))
  .where(and(eq(domains.status, 'freed' as const), eq(scores.isAbbr, false), notInArray(domains.tldType, CITY_TLDS)))
  .orderBy(sql`(${scores.aiBrandability} is not null) desc`, desc(scores.aiBrandability), desc(scores.score))
  .limit(12);

console.log('\nTop 12 (AI brandability ưu tiên):');
for (const r of reranked) console.log(`  ${r.name.padEnd(22)} AI=${r.ai ?? '-'}  heur=${r.score}`);
process.exit(0);
