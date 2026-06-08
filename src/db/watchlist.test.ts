import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from './client';
import {
  ensureUser,
  createSubscription,
  listSubscriptions,
  deleteSubscription,
  setActive,
} from './watchlist';

const hasDb = !!process.env.DATABASE_URL;
const d = hasDb ? describe : describe.skip;

d('watchlist CRUD (integration)', () => {
  beforeAll(async () => {
    const db = getDb();
    await db.execute(sql`truncate table users, subscriptions restart identity cascade`);
    await ensureUser('u1', 'a@b.com');
    await ensureUser('u2', 'b@b.com');
  });
  afterAll(() => closeDb());

  it('ensureUser idempotent', async () => {
    await ensureUser('u1', 'a@b.com'); // không throw, không tạo trùng
    const db = getDb();
    const n = await db.execute(sql`select count(*)::int as c from users`);
    expect((n as any)[0].c).toBe(2);
  });

  it('tạo + liệt kê watchlist của đúng user', async () => {
    await createSubscription('u1', { label: 'vn ngon', filter: { tld: ['vn'], minScore: 70 }, channels: ['email'] });
    await createSubscription('u2', { label: 'của u2', filter: {}, channels: ['telegram'] });
    const u1 = await listSubscriptions('u1');
    expect(u1).toHaveLength(1);
    expect(u1[0]!.label).toBe('vn ngon');
  });

  it('xóa scoped theo user (u2 không xóa được của u1)', async () => {
    const u1 = await listSubscriptions('u1');
    const id = u1[0]!.id;
    await deleteSubscription('u2', id); // sai owner → không xóa
    expect(await listSubscriptions('u1')).toHaveLength(1);
    await deleteSubscription('u1', id); // đúng owner → xóa
    expect(await listSubscriptions('u1')).toHaveLength(0);
  });

  it('toggle active', async () => {
    const s = await createSubscription('u1', { label: 'x', filter: {}, channels: ['email'] });
    await setActive('u1', s.id, false);
    const rows = await listSubscriptions('u1');
    expect(rows.find((r) => r.id === s.id)!.active).toBe(0);
  });
});
