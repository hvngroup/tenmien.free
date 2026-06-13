import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb } from './client';
import { watchlists } from './schema';
import { listDomains, listByNames, type FeedFilter, type FeedRow } from './queries';
import { listFavoriteNames } from './favorites';

export interface Watchlist {
  id: number;
  slug: string;
  userId: string;
  label: string;
  type: 'favorite' | 'ai';
  filter: FeedFilter | null;
  alertEnabled: boolean;
}

/** Token URL ngẫu nhiên không đoán được (~12 ký tự, an toàn URL). */
function genSlug(): string {
  return randomBytes(9).toString('base64url');
}

function rank(r: FeedRow): number {
  return r.aiBrandability ?? r.score;
}

function toWatchlist(r: typeof watchlists.$inferSelect): Watchlist {
  return {
    id: r.id,
    slug: r.slug,
    userId: r.userId,
    label: r.label,
    type: r.type,
    filter: (r.filter as FeedFilter) ?? null,
    alertEnabled: r.alertEnabled === 1,
  };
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
    .values({ userId, slug: genSlug(), label: 'Yêu thích', type: 'favorite', alertEnabled: hasAlert.length ? 0 : 1 })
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
  return rows.map(toWatchlist);
}

/** 1 watchlist của user theo SLUG ngẫu nhiên (null nếu không phải của user / không tồn tại). */
export async function getWatchlistBySlug(userId: string, slug: string): Promise<Watchlist | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(watchlists)
    .where(and(eq(watchlists.userId, userId), eq(watchlists.slug, slug)))
    .limit(1);
  return rows[0] ? toWatchlist(rows[0]) : null;
}

export async function createAiWatchlist(userId: string, label: string, filter: FeedFilter): Promise<string> {
  const db = getDb();
  const slug = genSlug();
  await db.insert(watchlists).values({ userId, slug, label, type: 'ai', filter });
  return slug;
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

/** Bật alert theo slug (migrate watchlist ẩn danh — chỉ 1 list/user nhận email). */
export async function setAlertBySlug(userId: string, slug: string): Promise<void> {
  const db = getDb();
  await db.update(watchlists).set({ alertEnabled: 0 }).where(eq(watchlists.userId, userId));
  await db
    .update(watchlists)
    .set({ alertEnabled: 1 })
    .where(and(eq(watchlists.userId, userId), eq(watchlists.slug, slug)));
}

/** Top N domain của 1 watchlist (favorite → domain ★ xếp theo điểm; ai → listDomains(filter)). */
export async function watchlistTop(
  userId: string,
  wl: Watchlist,
  limit: number,
  availableOnly = false,
): Promise<FeedRow[]> {
  if (wl.type === 'favorite') {
    const names = [...(await listFavoriteNames(userId))];
    const rows = await listByNames(names);
    return rows
      .filter((r) => !availableOnly || r.dnsStatus === 'available')
      .sort((a, b) => rank(b) - rank(a))
      .slice(0, limit);
  }
  return listDomains({ ...(wl.filter ?? {}), ...(availableOnly ? { dnsStatus: 'available' as const } : {}), limit });
}
