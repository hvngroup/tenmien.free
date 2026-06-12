import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { sql, eq } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { domains, scores, users, subscriptions, notifications } from '../db/schema';
import { deliverTelegram } from './telegram';

// CHỈ chạy trên DB local (test truncate bảng!) — không bao giờ trên remote/prod dù env trỏ nhầm.
const hasDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "");
const d = hasDb ? describe : describe.skip;

d('deliverTelegram (integration)', () => {
  beforeAll(async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    const db = getDb();
    await db.execute(
      sql`truncate table domains, domain_events, scores, users, subscriptions, notifications restart identity cascade`,
    );
    await db.insert(domains).values({ name: 'tien.vn', label: 'tien', tldType: 'vn', length: 4, ageYears: 1, sourceId: 1 });
    await db.insert(scores).values({ name: 'tien.vn', score: 80, scoreVersion: 1, reasons: [] });
    await db.insert(users).values({ id: 'u1', email: 'a@b.com', telegramChatId: '99999' });
    await db.insert(subscriptions).values({ id: 1, userId: 'u1', label: 'w', filter: {}, channels: ['telegram'], active: 1 });
    await db.insert(notifications).values({ subscriptionId: 1, domainName: 'tien.vn', channel: 'telegram', status: 'pending' });
  });
  afterAll(() => closeDb());

  it('gửi pending telegram → mark sent, gọi Bot API đúng chat', async () => {
    // mock fetch bằng spyOn (KHÔNG stubGlobal — phá undici, prior learning)
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{"ok":true}', { status: 200 }));

    const res = await deliverTelegram();
    expect(res).toEqual({ sent: 1, failed: 0 });

    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0]!;
    expect(String(url)).toContain('/bottest-token/sendMessage');
    expect(String((init as RequestInit).body)).toContain('99999'); // chat_id
    expect(String((init as RequestInit).body)).toContain('tien.vn');

    const db = getDb();
    const row = (await db.select().from(notifications).where(eq(notifications.id, 1)))[0]!;
    expect(row.status).toBe('sent');

    spy.mockRestore();
  });

  it('chạy lại không gửi nữa (đã sent, không còn pending)', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    const res = await deliverTelegram();
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
