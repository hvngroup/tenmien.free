import { sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains, domainEvents, scores, pollState } from '../db/schema';
import { score } from '../scoring/score';
import { loadDictionaries } from '../scoring/dictionaries';
import type { FreedDomainRow } from './types';
import type { TableKey } from './types';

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

  const newDomains: FreedDomainRow[] = [];
  let updated = 0;
  let maxSourceId = stateRow[0]?.maxSourceId ?? 0;

  for (const r of rows) {
    maxSourceId = Math.max(maxSourceId, r.id);

    // Đã tồn tại domain này chưa?
    const existing = await db
      .select({ name: domains.name })
      .from(domains)
      .where(sql`${domains.name} = ${r.domainName}`);

    if (existing.length === 0) {
      // Domain mới
      await db.insert(domains).values({
        name: r.domainName,
        label: r.domainLabel,
        tldType: r.sldName,
        length: r.domainLabel.length,
        ageYears: r.domainAge,
        status: 'freed',
        sourceId: r.id,
        freedAt: new Date(r.creationTime),
      });
      await db.insert(domainEvents).values({
        name: r.domainName,
        eventType: 'freed',
        revokeDate: r.deletedDate,
        sourceId: r.id,
      });
      const s = score({ label: r.domainLabel, sld: r.sldName, ageYears: r.domainAge }, dicts);
      await db.insert(scores).values({
        name: r.domainName,
        score: s.score,
        scoreVersion: s.version,
        reasons: s.reasons,
      });
      if (!coldStart) newDomains.push(r); // cold-start: seed im lặng
    } else {
      // Đã biết → cập nhật last_seen + source_id
      await db
        .update(domains)
        .set({ lastSeenAt: new Date(), sourceId: r.id })
        .where(sql`${domains.name} = ${r.domainName}`);
      updated++;
    }
  }

  // cập nhật poll_state
  await db
    .insert(pollState)
    .values({ tableKey, maxSourceId, lastPollAt: new Date() })
    .onConflictDoUpdate({
      target: pollState.tableKey,
      set: { maxSourceId, lastPollAt: new Date() },
    });

  return { newDomains, updated, coldStart, maxSourceId };
}
