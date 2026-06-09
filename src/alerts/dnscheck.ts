import dns from 'node:dns/promises';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains } from '../db/schema';

export type DnsStatus = 'taken' | 'available';

/** Tách resolver ra để test inject được (mặc định DNS thật). */
export interface DnsResolver {
  ns(d: string): Promise<string[]>;
  soa(d: string): Promise<unknown>;
  a(d: string): Promise<string[]>;
}
const realResolver: DnsResolver = {
  ns: (d) => dns.resolveNs(d),
  soa: (d) => dns.resolveSoa(d),
  a: (d) => dns.resolve4(d),
};

/**
 * Check 1 domain qua DNS. Có NS/SOA/A → 'taken' (chắc chắn đã đăng ký + cấu hình);
 * không có → 'available' (heuristic). `.vn` không có whois công khai nên DNS là nguồn
 * gọi-được-mọi-nơi tốt nhất.
 */
export async function checkDomainDns(
  name: string,
  resolver: DnsResolver = realResolver,
): Promise<{ status: DnsStatus; signals: { ns: boolean; soa: boolean; a: boolean } }> {
  const signals = { ns: false, soa: false, a: false };
  await Promise.all([
    resolver.ns(name).then((r) => { signals.ns = r.length > 0; }).catch(() => {}),
    resolver.soa(name).then(() => { signals.soa = true; }).catch(() => {}),
    resolver.a(name).then((r) => { signals.a = r.length > 0; }).catch(() => {}),
  ]);
  const active = signals.ns || signals.soa || signals.a;
  return { status: active ? 'taken' : 'available', signals };
}

/**
 * Batch DNS check (job 30'): check các domain đang 'freed', lưu dns_status + dns_checked_at.
 * Chạy theo lô để không mở quá nhiều DNS query cùng lúc.
 */
export async function runDnsCheck(
  opts: { limit?: number; concurrency?: number; resolver?: DnsResolver } = {},
): Promise<{ checked: number; taken: number; available: number }> {
  const { limit = 1000, concurrency = 20, resolver = realResolver } = opts;
  const db = getDb();
  const rows = await db
    .select({ name: domains.name })
    .from(domains)
    .where(eq(domains.status, 'freed'))
    .orderBy(sql`${domains.dnsCheckedAt} asc nulls first`) // ưu tiên cái lâu chưa check
    .limit(limit);

  let checked = 0;
  let taken = 0;
  let available = 0;
  for (let i = 0; i < rows.length; i += concurrency) {
    const batch = rows.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (r) => {
        const { status } = await checkDomainDns(r.name, resolver);
        await db
          .update(domains)
          .set({ dnsStatus: status, dnsCheckedAt: new Date() })
          .where(eq(domains.name, r.name));
        checked++;
        if (status === 'taken') taken++;
        else available++;
      }),
    );
  }
  return { checked, taken, available };
}
