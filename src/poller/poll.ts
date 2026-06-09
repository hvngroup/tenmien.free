import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { pollState } from '../db/schema';
import { fetchFreed } from './fetch';
import { persistRows } from './persist';
import { queueAlerts } from '../alerts/matcher';
import type { TableKey } from './types';

/**
 * Một vòng poll incremental cho một bảng:
 *   đọc high-water mark → fetch dòng mới hơn → persist → (sau này) alert newDomains.
 */
export async function pollOnce(table: TableKey, opts: { maxRows?: number } = {}) {
  const db = getDb();
  const state = await db
    .select()
    .from(pollState)
    .where(sql`${pollState.tableKey} = ${table}`);
  const sinceId = state[0]?.maxSourceId ?? 0;

  const rows = await fetchFreed(table, { sinceId, maxRows: opts.maxRows ?? 2000 });
  const res = await persistRows(rows, table);
  const queued = await queueAlerts(res.newDomains);

  // Dead-man's-switch: ping healthcheck ngoài (healthchecks.io...) khi poll thành công.
  // Ping ngừng = service báo poller chết. "Systems over heroes."
  const hb = process.env.HEARTBEAT_URL;
  if (hb) {
    try {
      await fetch(hb, { method: 'GET' });
    } catch {
      /* heartbeat lỗi không được làm hỏng poll */
    }
  }

  return { fetched: rows.length, queued, ...res };
}

// Chạy trực tiếp: `bun run src/poller/poll.ts [today|last30] [maxRows]`
// Backfill 30 ngày: `bun run src/poller/poll.ts last30 20000`
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const table = (process.argv[2] as TableKey) ?? 'today';
  const maxRows = process.argv[3] ? Number(process.argv[3]) : undefined;
  pollOnce(table, { maxRows })
    .then((r) => {
      console.log(`[poll:${table}]`, {
        fetched: r.fetched,
        new: r.newDomains.length,
        queued: r.queued,
        updated: r.updated,
        coldStart: r.coldStart,
        maxSourceId: r.maxSourceId,
      });
      if (r.newDomains.length) {
        console.log('  domain mới (alert candidates):');
        for (const d of r.newDomains.slice(0, 10)) console.log('   -', d.domainName);
      }
    })
    .catch((e) => {
      console.error('[poll] FAILED:', e);
      process.exitCode = 1;
    })
    .finally(closeDb);
}
