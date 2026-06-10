import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb } from './client';
import { watchlists } from './schema';
import { listDomains, listByNames, type FeedFilter, type FeedRow } from './queries';
import { listFavoriteNames } from './favorites';

export interface Watchlist {
  id: number;
  label: string;
  type: 'favorite' | 'ai';
  filter: FeedFilter | null;
  alertEnabled: boolean;
}

function rank(r: FeedRow): number {
  return r.aiBrandability ?? r.score;
}

/** Đảm bảo user có watchlist 'favorite' (tạo nếu chưa). Trả id. */
export async function ensureFavorite(userId: string): Promise<number> {
  const db = getDb();
  const ex = await db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(and(eq(watchlists.userId, userId), eq(watchlists.type, 'favorite')))
    .limit(1);
  if (ex[0]) return ex[0].id;
  const hasAlert = await db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(and(eq(watchlists.userId, userId), eq(watchlists.alertEnabled, 1)))
    .limit(1);
  const rows = await db
    .insert(watchlists)
    .values({ userId, label: 'Yêu thích', type: 'favorite', alertEnabled: hasAlert.length ? 0 : 1 })
    .returning({ id: watchlists.id });
  return rows[0]!.id;
}

/** Tất cả watchlist của user (favorite trước, rồi theo thời gian). */
export async function listWatchlists(userId: string): Promise<Watchlist[]> {
  await ensureFavorite(userId);
  const db = getDb();
  const rows = await db
    .select()
    .from(watchlists)
    .where(eq(watchlists.userId, userId))
    .orderBy(desc(eq(watchlists.type, 'favorite')), asc(watchlists.createdAt));
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    type: r.type,
    filter: (r.filter as FeedFilter) ?? null,
    alertEnabled: r.alertEnabled === 1,
  }));
}

/** 1 watchlist của user theo id (null nếu không phải của user). */
export async function getWatchlist(userId: string, id: number): Promise<Watchlist | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(watchlists)
    .where(and(eq(watchlists.userId, userId), eq(watchlists.id, id)))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  return { id: r.id, label: r.label, type: r.type, filter: (r.filter as FeedFilter) ?? null, alertEnabled: r.alertEnabled === 1 };
}

export async function createAiWatchlist(userId: string, label: string, filter: FeedFilter): Promise<number> {
  const db = getDb();
  const rows = await db
    .insert(watchlists)
    .values({ userId, label, type: 'ai', filter })
    .returning({ id: watchlists.id });
  return rows[0]!.id;
}

/** Xóa watchlist (KHÔNG xóa được favorite). */
export async function deleteWatchlist(userId: string, id: number): Promise<void> {
  const db = getDb();
  await db
    .delete(watchlists)
    .where(and(eq(watchlists.userId, userId), eq(watchlists.id, id), eq(watchlists.type, 'ai')));
}

/** Chọn watchlist nhận email alert (chỉ 1/user). */
export async function setAlertWatchlist(userId: string, id: number): Promise<void> {
  const db = getDb();
  await db.update(watchlists).set({ alertEnabled: 0 }).where(eq(watchlists.userId, userId));
  await db
    .update(watchlists)
    .set({ alertEnabled: 1 })
    .where(and(eq(watchlists.userId, userId), eq(watchlists.id, id)));
}

/** Top N domain của 1 watchlist (favorite → domain ★ xếp theo điểm; ai → listDomains(filter)). */
export async function watchlistTop(userId: string, wl: Watchlist, limit: number): Promise<FeedRow[]> {
  if (wl.type === 'favorite') {
    const names = [...(await listFavoriteNames(userId))];
    const rows = await listByNames(names);
    return rows.sort((a, b) => rank(b) - rank(a)).slice(0, limit);
  }
  return listDomains({ ...(wl.filter ?? {}), limit });
}
