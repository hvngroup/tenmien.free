import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { persistRows } from './persist';
import type { FreedDomainRow } from './types';

/**
 * Integration test trên Postgres thật (local docker hoặc DATABASE_URL bất kỳ).
 * Khóa 2 hành vi CRITICAL eng review đánh dấu: cold-start im lặng + dedup high-water mark.
 * Bỏ qua nếu không có DATABASE_URL.
 */
// CHỈ chạy trên DB local (test truncate bảng!) — không bao giờ trên remote/prod dù env trỏ nhầm.
const hasDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
const d = hasDb ? describe : describe.skip;

function row(id: number, name: string, label: string, sld: string, age = 1): FreedDomainRow {
  return {
    id,
    domainName: name,
    domainLabel: label,
    sldName: sld,
    domainType: 'ASCII',
    idnDomainName: null,
    deletedDate: '2026-06-08',
    creationTime: '2026-06-08T01:00:00',
    domainAge: age,
  };
}

d('persistRows (integration)', () => {
  beforeAll(async () => {
    const db = getDb();
    await db.execute(
      sql`truncate table domains, domain_events, scores, poll_state restart identity cascade`,
    );
  });
  afterAll(() => closeDb());

  it('cold-start: seed im lặng, KHÔNG có alert candidate', async () => {
    const res = await persistRows(
      [row(1, 'a.vn', 'a', 'vn'), row(2, 'shop.vn', 'shop', 'vn')],
      'today',
    );
    expect(res.coldStart).toBe(true);
    expect(res.newDomains).toHaveLength(0); // seed im lặng
    expect(res.maxSourceId).toBe(2);
  });

  it('incremental: domain mới hơn high-water → alert candidate', async () => {
    const res = await persistRows([row(3, 'tien.vn', 'tien', 'vn')], 'today');
    expect(res.coldStart).toBe(false);
    expect(res.newDomains.map((r) => r.domainName)).toEqual(['tien.vn']);
  });

  it('dedup: poll lại cùng domain → KHÔNG alert lại, chỉ update', async () => {
    const res = await persistRows([row(3, 'tien.vn', 'tien', 'vn')], 'today');
    expect(res.newDomains).toHaveLength(0);
    expect(res.updated).toBe(1);
  });
});
