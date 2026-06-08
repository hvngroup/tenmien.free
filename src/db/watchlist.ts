import { and, eq, desc } from 'drizzle-orm';
import { getDb } from './client';
import { users, subscriptions } from './schema';
import type { DomainFilter } from '../core/filter';

/** Đảm bảo public.users có row cho user (đồng bộ từ Supabase Auth khi đăng nhập). */
export async function ensureUser(id: string, email: string): Promise<void> {
  const db = getDb();
  await db
    .insert(users)
    .values({ id, email })
    .onConflictDoNothing({ target: users.id });
}

export async function setTelegramChatId(userId: string, chatId: string): Promise<void> {
  const db = getDb();
  await db.update(users).set({ telegramChatId: chatId }).where(eq(users.id, userId));
}

export interface NewSubscription {
  label: string;
  filter: DomainFilter;
  channels: string[];
}

export async function createSubscription(userId: string, s: NewSubscription) {
  const db = getDb();
  const [row] = await db
    .insert(subscriptions)
    .values({ userId, label: s.label, filter: s.filter, channels: s.channels, active: 1 })
    .returning();
  return row!;
}

export async function listSubscriptions(userId: string) {
  const db = getDb();
  return db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.createdAt));
}

/** Xóa — scoped theo userId để user A không xóa watchlist user B. */
export async function deleteSubscription(userId: string, id: number) {
  const db = getDb();
  await db
    .delete(subscriptions)
    .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));
}

export async function setActive(userId: string, id: number, active: boolean) {
  const db = getDb();
  await db
    .update(subscriptions)
    .set({ active: active ? 1 : 0 })
    .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, userId)));
}
