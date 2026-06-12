import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql, eq } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { domains } from '../db/schema';
import { checkDomainDns, runDnsCheck, type DnsResolver } from './dnscheck';

// Resolver giả: domain trong `taken` có NS; còn lại reject (no DNS).
function fakeResolver(taken: Set<string>): DnsResolver {
  const ok = (d: string) => (taken.has(d) ? Promise.resolve(['ns1.x']) : Promise.reject(new Error('ENOTFOUND')));
  return { ns: ok, soa: (d) => (taken.has(d) ? Promise.resolve({}) : Promise.reject(new Error('x'))), a: ok };
}

describe('checkDomainDns', () => {
  it('có NS → taken', async () => {
    const r = await checkDomainDns('fpt.vn', fakeResolver(new Set(['fpt.vn'])));
    expect(r.status).toBe('taken');
    expect(r.signals.ns).toBe(true);
  });
  it('không DNS → available', async () => {
    const r = await checkDomainDns('free.vn', fakeResolver(new Set()));
    expect(r.status).toBe('available');
  });
});

// CHỈ chạy trên DB local (test truncate bảng!) — không bao giờ trên remote/prod dù env trỏ nhầm.
const hasDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
const d = hasDb ? describe : describe.skip;

d('runDnsCheck (integration)', () => {
  beforeAll(async () => {
    const db = getDb();
    await db.execute(sql`truncate table domains restart identity cascade`);
    await db.insert(domains).values([
      { name: 'taken.vn', label: 'taken', tldType: 'vn', length: 5, ageYears: 1, sourceId: 1, status: 'freed' },
      { name: 'free.vn', label: 'free', tldType: 'vn', length: 4, ageYears: 1, sourceId: 2, status: 'freed' },
    ]);
  });
  afterAll(() => closeDb());

  it('cập nhật dns_status cho domain freed', async () => {
    const r = await runDnsCheck({ resolver: fakeResolver(new Set(['taken.vn'])) });
    expect(r.checked).toBe(2);
    expect(r.taken).toBe(1);
    expect(r.available).toBe(1);
    const db = getDb();
    const rows = await db.select().from(domains).where(eq(domains.status, 'freed'));
    const map = Object.fromEntries(rows.map((x) => [x.name, x.dnsStatus]));
    expect(map['taken.vn']).toBe('taken');
    expect(map['free.vn']).toBe('available');
    expect(rows.every((x) => x.dnsCheckedAt != null)).toBe(true);
  });
});
