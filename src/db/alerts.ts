import { eq } from 'drizzle-orm';
import { getDb } from './client';
import { aiAlerts } from './schema';
import type { FeedFilter } from './queries';

export interface AiAlert {
  description: string;
  filter: FeedFilter;
  createdAt: Date;
  lastSentAt: Date | null;
}

/** Cảnh báo AI của user (mỗi user 1 cái). */
export async function getAlert(userId: string): Promise<AiAlert | null> {
  const db = getDb();
  const rows = await db.select().from(aiAlerts).where(eq(aiAlerts.userId, userId)).limit(1);
  const r = rows[0];
  if (!r) return null;
  return { description: r.description, filter: r.filter as FeedFilter, createdAt: r.createdAt, lastSentAt: r.lastSentAt };
}

/** Tạo/ghi đè cảnh báo AI (1 cái/user). */
export async function upsertAlert(userId: string, description: string, filter: FeedFilter): Promise<void> {
  const db = getDb();
  await db
    .insert(aiAlerts)
    .values({ userId, description, filter })
    .onConflictDoUpdate({ target: aiAlerts.userId, set: { description, filter, createdAt: new Date() } });
}

export async function deleteAlert(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(aiAlerts).where(eq(aiAlerts.userId, userId));
}
