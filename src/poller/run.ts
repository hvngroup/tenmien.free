import { fetchFreed } from './fetch.js';
import { score } from '../scoring/score.js';
import { loadDictionaries } from '../scoring/dictionaries.js';

/**
 * Smoke-run thủ công: `bun run poll` (hoặc `npx tsx src/poller/run.ts`).
 * Kéo domain mới nhất, chấm điểm, in TOP theo điểm — chứng minh extraction + scoring chạy.
 */
async function main() {
  const since = Number(process.argv[2] ?? 0);
  console.log(`[poll] fetching today's freed domains (sinceId > ${since})...`);
  const t0 = Date.now();
  const rows = await fetchFreed('today', { sinceId: since, maxRows: 300 });
  const ms = Date.now() - t0;
  console.log(`[poll] got ${rows.length} rows in ${ms}ms\n`);

  const dicts = loadDictionaries();
  const scored = rows
    .map((r) => ({ r, s: score({ label: r.domainLabel, sld: r.sldName, ageYears: r.domainAge }, dicts) }))
    .sort((a, b) => b.s.score - a.s.score);

  console.log('TOP 15 theo điểm:');
  for (const { r, s } of scored.slice(0, 15)) {
    const why = s.reasons.filter((x) => x.points > 0).map((x) => `${x.factor}+${x.points}`).join(' ');
    console.log(`  ${String(s.score).padStart(3)}  ${r.domainName.padEnd(26)} age=${r.domainAge}y  [${why}]`);
  }
  if (rows.length) {
    console.log(`\n[poll] high-water mark (max id) = ${Math.max(...rows.map((r) => r.id))}`);
  }
}

main().catch((e) => {
  console.error('[poll] FAILED:', e);
  process.exit(1);
});
