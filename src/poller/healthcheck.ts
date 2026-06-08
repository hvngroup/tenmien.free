import { getDb, closeDb } from '../db/client';
import { pollState } from '../db/schema';

/**
 * Dead-man's-switch (local): kiểm tra poll_state.last_poll_at có quá cũ không.
 * Exit 1 nếu poller im quá ngưỡng (mặc định 90 phút) → launchd/cron/monitor bắt được.
 *   bun run src/poller/healthcheck.ts [maxAgeMinutes]
 */
async function main() {
  const maxAgeMin = Number(process.argv[2] ?? 90);
  const db = getDb();
  const rows = await db.select().from(pollState);

  if (rows.length === 0) {
    console.error('[health] CHƯA có lần poll nào (poll_state rỗng)');
    process.exitCode = 1;
    return;
  }

  const now = Date.now();
  let stale = false;
  for (const r of rows) {
    const last = r.lastPollAt ? new Date(r.lastPollAt).getTime() : 0;
    const ageMin = (now - last) / 60_000;
    const ok = ageMin <= maxAgeMin;
    console.log(`[health] ${r.tableKey}: poll cuối ${ageMin.toFixed(1)} phút trước ${ok ? 'OK' : 'STALE'}`);
    if (!ok) stale = true;
  }
  if (stale) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error('[health] FAILED:', e);
    process.exitCode = 1;
  })
  .finally(closeDb);
