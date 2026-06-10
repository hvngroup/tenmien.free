import { inArray, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains, domainEvents, scores, pollState } from '../db/schema';
import { score } from '../scoring/score';
import { loadDictionaries } from '../scoring/dictionaries';
import type { FreedDomainRow } from './types';
import type { TableKey } from './types';

const CHUNK = 500; // tránh giới hạn param của postgres

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export interface PersistResult {
  /** Số domain lần đầu thấy (status=freed) — ứng viên alert (rỗng khi cold-start). */
  newDomains: FreedDomainRow[];
  /** Số domain đã biết, chỉ cập nhật last_seen. */
  updated: number;
  /** Lần poll đầu tiên cho table này (seed im lặng, KHÔNG alert). */
  coldStart: boolean;
  /** High-water mark mới. */
  maxSourceId: number;
}

/**
 * Ghi các dòng poll được vào DB.
 *
 *   FreedDomainRow[]                  domain mới?
 *        │                          ┌── có ──▶ insert domains(status=freed)
 *        ▼                          │          + domain_events(freed) + scores
 *   với mỗi row ──▶ upsert domains ─┤
 *                                   └── đã có ─▶ update last_seen_at (+ source_id)
 *
 *   cold-start (poll_state chưa có / maxSourceId=0): seed hết IM LẶNG, newDomains=[].
 */
export async function persistRows(
  rows: FreedDomainRow[],
  tableKey: TableKey,
): Promise<PersistResult> {
  const db = getDb();
  const dicts = loadDictionaries();

  // mốc high-water hiện tại + cold-start?
  const stateRow = await db
    .select()
    .from(pollState)
    .where(sql`${pollState.tableKey} = ${tableKey}`);
  // Cold-start = lần poll ĐẦU TIÊN cho table này (chưa có poll_state row). KHÔNG dùng
  // maxSourceId===0 làm tín hiệu (sẽ nhầm khi reset thủ công / poll lại).
  const coldStart = stateRow.length === 0;

  let maxSourceId = stateRow[0]?.maxSourceId ?? 0;
  for (const r of rows) maxSourceId = Math.max(maxSourceId, r.id);

  // Dedup theo name trong cùng lô (list có thể trùng) — giữ id cao nhất.
  const byName = new Map<string, FreedDomainRow>();
  for (const r of rows) {
    const prev = byName.get(r.domainName);
    if (!prev || r.id > prev.id) byName.set(r.domainName, r);
  }
  const uniqueRows = [...byName.values()];

  // Bulk: tên nào đã có trong DB?
  const existing = new Set<string>();
  for (const c of chunk(uniqueRows.map((r) => r.domainName), CHUNK)) {
    const found = await db.select({ name: domains.name }).from(domains).where(inArray(domains.name, c));
    for (const x of found) existing.add(x.name);
  }

  const newRows = uniqueRows.filter((r) => !existing.has(r.domainName));
  const knownRows = uniqueRows.filter((r) => existing.has(r.domainName));

  // Bulk insert domain mới + events + scores (theo lô).
  for (const c of chunk(newRows, CHUNK)) {
    await db.insert(domains).values(
      c.map((r) => ({
        name: r.domainName,
        label: r.domainLabel,
        tldType: r.sldName,
        length: r.domainLabel.length,
        ageYears: r.domainAge,
        status: 'freed' as const,
        sourceId: r.id,
        freedAt: new Date(r.creationTime),
      })),
    ).onConflictDoNothing();
    await db.insert(domainEvents).values(
      c.map((r) => ({ name: r.domainName, eventType: 'freed' as const, revokeDate: r.deletedDate, sourceId: r.id })),
    );
    await db.insert(scores).values(
      c.map((r) => {
        const s = score({ label: r.domainLabel, sld: r.sldName, ageYears: r.domainAge }, dicts);
        return { name: r.domainName, score: s.score, scoreVersion: s.version, reasons: s.reasons, isAbbr: s.isAbbr };
      }),
    ).onConflictDoNothing();
  }

  // Bulk update last_seen cho domain đã biết (theo lô).
  const now = new Date();
  for (const c of chunk(knownRows.map((r) => r.domainName), CHUNK)) {
    await db.update(domains).set({ lastSeenAt: now }).where(inArray(domains.name, c));
  }

  await db
    .insert(pollState)
    .values({ tableKey, maxSourceId, lastPollAt: now })
    .onConflictDoUpdate({ target: pollState.tableKey, set: { maxSourceId, lastPollAt: now } });

  return {
    newDomains: coldStart ? [] : newRows, // cold-start: seed im lặng
    updated: knownRows.length,
    coldStart,
    maxSourceId,
  };
}
