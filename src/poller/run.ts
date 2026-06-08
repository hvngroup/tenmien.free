import { fetchFreed } from './fetch.js';

/**
 * Smoke-run thủ công: `bun run poll` (hoặc `npx tsx src/poller/run.ts`).
 * Kéo vài dòng mới nhất từ bảng "hôm nay" và in ra — chứng minh extraction chạy.
 */
async function main() {
  const since = Number(process.argv[2] ?? 0);
  console.log(`[poll] fetching today's freed domains (sinceId > ${since})...`);
  const t0 = Date.now();
  const rows = await fetchFreed('today', { sinceId: since, maxRows: 20 });
  const ms = Date.now() - t0;
  console.log(`[poll] got ${rows.length} rows in ${ms}ms`);
  for (const r of rows.slice(0, 20)) {
    console.log(
      `  #${r.id}  ${r.domainName.padEnd(28)} label=${r.domainLabel.padEnd(16)} tld=${r.sldName.padEnd(7)} age=${r.domainAge}y freed=${r.deletedDate} (${r.creationTime})`,
    );
  }
  if (rows.length) {
    const maxId = Math.max(...rows.map((r) => r.id));
    console.log(`[poll] high-water mark (max id) = ${maxId}`);
  }
}

main().catch((e) => {
  console.error('[poll] FAILED:', e);
  process.exit(1);
});
