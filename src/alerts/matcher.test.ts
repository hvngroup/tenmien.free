import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { domains, scores, users, subscriptions, notifications } from '../db/schema';
import { queueAlerts } from './matcher';
import type { FreedDomainRow } from '../poller/types';

// CHỈ chạy trên DB local (test truncate bảng!) — không bao giờ trên remote/prod dù env trỏ nhầm.
const hasDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
const d = hasDb ? describe : describe.skip;

function freed(name: string, label: string, sld: string): FreedDomainRow {
  return {
    id: 1,
    domainName: name,
    domainLabel: label,
    sldName: sld,
    domainType: 'ASCII',
    idnDomainName: null,
    deletedDate: '2026-06-08',
    creationTime: '2026-06-08T01:00:00',
    domainAge: 1,
  };
}

d('queueAlerts (integration)', () => {
  beforeAll(async () => {
    const db = getDb();
    await db.execute(
      sql`truncate table domains, domain_events, scores, users, subscriptions, notifications restart identity cascade`,
    );
    // domain "tien.vn" điểm 80, "long.com.vn" điểm 40
    await db.insert(domains).values([
      { name: 'tien.vn', label: 'tien', tldType: 'vn', length: 4, ageYears: 1, sourceId: 1 },
      { name: 'long.com.vn', label: 'long', tldType: 'com.vn', length: 4, ageYears: 1, sourceId: 2 },
    ]);
    await db.insert(scores).values([
      { name: 'tien.vn', score: 80, scoreVersion: 1, reasons: [] },
      { name: 'long.com.vn', score: 40, scoreVersion: 1, reasons: [] },
    ]);
    await db.insert(users).values({ id: 'u1', email: 'a@b.com' });
    // watchlist: chỉ .vn, điểm >= 70, kênh email → chỉ tien.vn khớp
    await db.insert(subscriptions).values({
      id: 1,
      userId: 'u1',
      label: 'vn ngon',
      filter: { tld: ['vn'], minScore: 70 },
      channels: ['email'],
      active: 1,
    });
  });
  afterAll(() => closeDb());

  it('chỉ queue domain khớp filter', async () => {
    const n = await queueAlerts([freed('tien.vn', 'tien', 'vn'), freed('long.com.vn', 'long', 'com.vn')]);
    expect(n).toBe(1); // chỉ tien.vn khớp (.vn + score>=70)
    const db = getDb();
    const rows = await db.select().from(notifications);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.domainName).toBe('tien.vn');
    expect(rows[0]!.channel).toBe('email');
  });

  it('idempotent: chạy lại KHÔNG tạo trùng', async () => {
    const n = await queueAlerts([freed('tien.vn', 'tien', 'vn')]);
    expect(n).toBe(0);
    const db = getDb();
    const rows = await db.select().from(notifications);
    expect(rows).toHaveLength(1); // vẫn 1
  });
});
