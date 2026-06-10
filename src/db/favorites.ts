import { and, desc, eq } from 'drizzle-orm';
import { getDb } from './client';
import { favorites } from './schema';

/** Tập tên domain user đã ★ (để feed tô sao). */
export async function listFavoriteNames(userId: string): Promise<Set<string>> {
  const db = getDb();
  const rows = await db.select({ name: favorites.domainName }).from(favorites).where(eq(favorites.userId, userId));
  return new Set(rows.map((r) => r.name));
}

/** Danh sách domain yêu thích (mới nhất trước). */
export async function listFavorites(userId: string): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ name: favorites.domainName })
    .from(favorites)
    .where(eq(favorites.userId, userId))
    .orderBy(desc(favorites.createdAt));
  return rows.map((r) => r.name);
}

/** Bật/tắt ★ cho 1 domain. Trả về true nếu giờ đang yêu thích. */
export async function toggleFavorite(userId: string, domain: string): Promise<boolean> {
  const db = getDb();
  const where = and(eq(favorites.userId, userId), eq(favorites.domainName, domain));
  const existing = await db.select({ id: favorites.id }).from(favorites).where(where).limit(1);
  if (existing.length) {
    await db.delete(favorites).where(where);
    return false;
  }
  await db.insert(favorites).values({ userId, domainName: domain }).onConflictDoNothing();
  return true;
}
