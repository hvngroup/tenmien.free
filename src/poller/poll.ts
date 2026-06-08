import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client.js';
import { pollState } from '../db/schema.js';
import { fetchFreed } from './fetch.js';
import { persistRows } from './persist.js';
import type { TableKey } from './types.js';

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

  return { fetched: rows.length, ...res };
}

// Chạy trực tiếp: `bun run src/poller/poll.ts [today|last30]`
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const table = (process.argv[2] as TableKey) ?? 'today';
  pollOnce(table)
    .then((r) => {
      console.log(`[poll:${table}]`, {
        fetched: r.fetched,
        new: r.newDomains.length,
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
