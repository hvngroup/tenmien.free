/**
 * Rerank thủ công: top N domain (heuristic, loại viết tắt + đuôi tỉnh) → AI brandability.
 * Chạy: bun scripts/rerank.ts [N]   (mặc định 200; DATABASE_URL + ANTHROPIC_API_KEY từ .env.local)
 */
import { and, desc, eq, notInArray, sql } from 'drizzle-orm';
import { getDb } from '../src/db/client';
import { domains, scores } from '../src/db/schema';
import { rerankTop } from '../src/ai/rerank';
import { CITY_TLDS } from '../src/core/tlds';

const N = Number(process.argv[2]) || 200;
const db = getDb();

console.log(`Chấm AI brandability cho top ${N}…`);
const n = await rerankTop(N);
console.log(`Đã chấm ${n} domain.`);

const reranked = await db
  .select({ name: domains.name, score: scores.score, ai: scores.aiBrandability })
  .from(domains)
  .innerJoin(scores, eq(scores.name, domains.name))
  .where(and(eq(domains.status, 'freed' as const), eq(scores.isAbbr, false), notInArray(domains.tldType, CITY_TLDS)))
  .orderBy(sql`(${scores.aiBrandability} is not null) desc`, desc(scores.aiBrandability), desc(scores.score))
  .limit(15);

console.log('\nTop 15 (AI brandability ưu tiên):');
for (const r of reranked) console.log(`  ${r.name.padEnd(22)} AI=${r.ai ?? '-'}  heur=${r.score}`);
process.exit(0);
