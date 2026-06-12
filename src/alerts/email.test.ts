import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { sql, eq } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { domains, scores, users, subscriptions, notifications } from '../db/schema';
import { deliverEmail } from './email';

// CHỈ chạy trên DB local (test truncate bảng!) — không bao giờ trên remote/prod dù env trỏ nhầm.
const hasDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
const d = hasDb ? describe : describe.skip;

d('deliverEmail (integration)', () => {
  beforeAll(async () => {
    process.env.RESEND_API_KEY = 'test-key';
    const db = getDb();
    await db.execute(
      sql`truncate table domains, domain_events, scores, users, subscriptions, notifications restart identity cascade`,
    );
    await db.insert(domains).values({ name: 'tien.vn', label: 'tien', tldType: 'vn', length: 4, ageYears: 1, sourceId: 1 });
    await db.insert(scores).values({ name: 'tien.vn', score: 80, scoreVersion: 1, reasons: [] });
    await db.insert(users).values({ id: 'u1', email: 'me@vndrop.com' });
    await db.insert(subscriptions).values({ id: 1, userId: 'u1', label: 'w', filter: {}, channels: ['email'], active: 1 });
    await db.insert(notifications).values({ subscriptionId: 1, domainName: 'tien.vn', channel: 'email', status: 'pending' });
  });
  afterAll(() => closeDb());

  it('gửi pending email → mark sent, gọi Resend với đúng email', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    const res = await deliverEmail();
    expect(res).toEqual({ sent: 1, failed: 0 });
    const [url, init] = spy.mock.calls[0]!;
    expect(String(url)).toContain('api.resend.com');
    expect(String((init as RequestInit).body)).toContain('me@vndrop.com');
    const db = getDb();
    expect((await db.select().from(notifications).where(eq(notifications.id, 1)))[0]!.status).toBe('sent');
    spy.mockRestore();
  });

  it('idempotent: chạy lại không gửi', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    expect(await deliverEmail()).toEqual({ sent: 0, failed: 0 });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
