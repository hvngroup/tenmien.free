/**
 * Rerank AI song song cho .vn CHƯA đăng ký (dns available), theo band điểm thô cao→thấp.
 * W worker chạy `claude -p` (Sonnet subscription) ĐỒNG THỜI → nhanh ~W lần. Mỗi worker
 * xử lý partition riêng (round-robin) nên không trùng. Backoff khi throttle.
 *
 *   bun run scripts/rerank-parallel.ts [minScore=70] [workers=3] [maxScore=101]
 *   vd ≥70:   bun run scripts/rerank-parallel.ts 70 3
 *      60-69: bun run scripts/rerank-parallel.ts 60 3 70
 */
import { and, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { getDb, closeDb } from '../src/db/client';
import { domains, scores } from '../src/db/schema';
import { saveAnalysis } from '../src/db/analysis';
import { BATCH, MODEL_LABEL, scoreBatchViaCLI, type UnscoredRow } from '../src/poller/rerank-claude';

const MIN_SCORE = Number(process.argv[2] ?? 70);
const WORKERS = Number(process.argv[3] ?? 3);
const MAX_SCORE = process.argv[4] ? Number(process.argv[4]) : 101;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function candidates(): Promise<UnscoredRow[]> {
  const db = getDb();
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
    .where(
      and(
        eq(domains.status, 'freed' as const),
        eq(domains.tldType, 'vn'),
        eq(domains.dnsStatus, 'available'), // CHỈ chưa đăng ký
        eq(scores.isAbbr, false),
        isNull(scores.aiBrandability),
        gte(scores.score, MIN_SCORE),
        lt(scores.score, MAX_SCORE),
      ),
    )
    .orderBy(desc(scores.score));
}

let done = 0;
let failed = 0;

async function worker(id: number, rows: UnscoredRow[]): Promise<void> {
  const db = getDb();
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    let tries = 0;
    while (true) {
      try {
        const map = await scoreBatchViaCLI(batch);
        for (const r of batch) {
          const a = map.get(r.name);
          if (!a) continue;
          await saveAnalysis(r.name, a, MODEL_LABEL).catch(() => {});
          await db.update(scores).set({ aiBrandability: a.brandability }).where(eq(scores.name, r.name));
          done += 1;
        }
        break; // lô xong
      } catch (e) {
        tries += 1;
        const msg = e instanceof Error ? e.message : String(e);
        if (tries === 1) {
          // lỗi lần đầu (throttle?) → chờ ngắn rồi thử lại
          await sleep(60_000);
          continue;
        }
        if (tries === 2) {
          // vẫn lỗi → throttle window, chờ 10 phút
          console.error(`[w${id}] throttle (${msg.slice(0, 60)}) → ngủ 10 phút`);
          await sleep(600_000);
          continue;
        }
        // 3 lần fail → bỏ lô này, đi tiếp
        console.error(`[w${id}] BỎ lô @${i} sau 3 lần lỗi: ${msg.slice(0, 80)}`);
        failed += batch.length;
        break;
      }
    }
  }
}

async function main() {
  const all = await candidates();
  console.log(`[parallel] band [${MIN_SCORE},${MAX_SCORE}) available chưa-AI: ${all.length} domain · ${WORKERS} worker`);
  if (!all.length) {
    await closeDb();
    return process.exit(0);
  }
  // partition round-robin → mỗi worker có cả cao lẫn thấp, kết thúc cùng lúc
  const parts: UnscoredRow[][] = Array.from({ length: WORKERS }, () => []);
  all.forEach((r, idx) => parts[idx % WORKERS]!.push(r));

  // log tiến độ định kỳ
  const t0 = Date.now();
  const timer = setInterval(() => {
    const rate = done / Math.max(1, (Date.now() - t0) / 60_000);
    const left = all.length - done - failed;
    console.log(`[parallel] đã chấm ${done}/${all.length} · bỏ ${failed} · ${rate.toFixed(0)}/phút · còn ~${(left / Math.max(rate, 1)).toFixed(0)} phút`);
  }, 60_000);

  await Promise.all(parts.map((p, i) => worker(i + 1, p)));
  clearInterval(timer);
  console.log(`[parallel] XONG: chấm ${done} · bỏ ${failed} · ${((Date.now() - t0) / 60_000).toFixed(1)} phút`);
  await closeDb();
  process.exit(0);
}

main().catch(async (e) => {
  console.error('[parallel] LỖI:', e instanceof Error ? e.message : e);
  await closeDb();
  process.exit(1);
});
