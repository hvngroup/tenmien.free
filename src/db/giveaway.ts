import { and, desc, eq, isNull, isNotNull, sql } from 'drizzle-orm';
import { getDb } from './client';
import { giveaways, giveawayEntries, giveawayVotes, users } from './schema';

export interface Giveaway {
  id: number;
  domainName: string;
  title: string | null;
  startsAt: Date;
  endsAt: Date;
  isOpen: boolean; // còn nhận bài (now <= endsAt, chưa có người thắng)
}

export interface GiveawayEntry {
  id: number;
  userId: string;
  email: string;
  idea: string;
  createdAt: Date;
  votes: number;
  youVoted: boolean;
}

export interface PastGiveaway {
  id: number;
  domainName: string;
  endsAt: Date;
  winnerEmail: string | null;
  winnerIdea: string | null;
  entryCount: number;
}

/** Giveaway đang chạy = cái mới nhất chưa có người thắng. */
export async function getActiveGiveaway(): Promise<Giveaway | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(giveaways)
    .where(isNull(giveaways.winnerUserId))
    .orderBy(desc(giveaways.id))
    .limit(1);
  const g = rows[0];
  if (!g) return null;
  return {
    id: g.id,
    domainName: g.domainName,
    title: g.title,
    startsAt: g.startsAt,
    endsAt: g.endsAt,
    isOpen: g.endsAt.getTime() >= Date.now(),
  };
}

/**
 * Các bài dự thi (kèm email để hiển thị tên ẩn) + số upvote, xếp NHIỀU VOTE TRƯỚC.
 * `viewerId` = user đang xem (đánh dấu youVoted); null nếu khách.
 */
export async function getEntries(giveawayId: number, viewerId?: string | null): Promise<GiveawayEntry[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: giveawayEntries.id,
      userId: giveawayEntries.userId,
      email: users.email,
      idea: giveawayEntries.idea,
      createdAt: giveawayEntries.createdAt,
      votes: sql<number>`count(${giveawayVotes.id})::int`,
      youVoted: viewerId
        ? sql<boolean>`bool_or(${giveawayVotes.userId} = ${viewerId})`
        : sql<boolean>`false`,
    })
    .from(giveawayEntries)
    .innerJoin(users, eq(users.id, giveawayEntries.userId))
    .leftJoin(giveawayVotes, eq(giveawayVotes.entryId, giveawayEntries.id))
    .where(eq(giveawayEntries.giveawayId, giveawayId))
    .groupBy(giveawayEntries.id, users.email)
    .orderBy(desc(sql`count(${giveawayVotes.id})`), desc(giveawayEntries.createdAt));
  return rows.map((r) => ({ ...r, youVoted: !!r.youVoted }));
}

/**
 * Bật/tắt upvote của user cho 1 entry. Trả về trạng thái + tổng vote mới.
 * Chỉ cho phép vote entry thuộc giveaway ĐANG MỞ và KHÔNG phải bài của chính mình.
 */
export async function toggleVote(entryId: number, userId: string): Promise<{ voted: boolean; votes: number }> {
  const db = getDb();
  const ex = await db
    .select({ id: giveawayVotes.id })
    .from(giveawayVotes)
    .where(and(eq(giveawayVotes.entryId, entryId), eq(giveawayVotes.userId, userId)))
    .limit(1);
  if (ex.length) {
    await db.delete(giveawayVotes).where(and(eq(giveawayVotes.entryId, entryId), eq(giveawayVotes.userId, userId)));
  } else {
    await db.insert(giveawayVotes).values({ entryId, userId }).onConflictDoNothing();
  }
  const cnt = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(giveawayVotes)
    .where(eq(giveawayVotes.entryId, entryId));
  return { voted: ex.length === 0, votes: cnt[0]?.n ?? 0 };
}

/** entryId có thuộc giveaway đang mở không (để chặn vote bài đã đóng) + userId chủ bài. */
export async function getEntryMeta(entryId: number): Promise<{ giveawayId: number; ownerId: string } | null> {
  const db = getDb();
  const r = await db
    .select({ giveawayId: giveawayEntries.giveawayId, ownerId: giveawayEntries.userId })
    .from(giveawayEntries)
    .where(eq(giveawayEntries.id, entryId))
    .limit(1);
  return r[0] ?? null;
}

/** Bài của 1 user trong 1 giveaway (null nếu chưa gửi). */
export async function getUserEntry(giveawayId: number, userId: string): Promise<string | null> {
  const db = getDb();
  const rows = await db
    .select({ idea: giveawayEntries.idea })
    .from(giveawayEntries)
    .where(and(eq(giveawayEntries.giveawayId, giveawayId), eq(giveawayEntries.userId, userId)))
    .limit(1);
  return rows[0]?.idea ?? null;
}

/** Lịch sử giveaway đã có người thắng (mới nhất trước). */
export async function getPastGiveaways(limit = 20): Promise<PastGiveaway[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: giveaways.id,
      domainName: giveaways.domainName,
      endsAt: giveaways.endsAt,
      winnerEmail: users.email,
      winnerIdea: giveaways.winnerIdea,
    })
    .from(giveaways)
    .leftJoin(users, eq(users.id, giveaways.winnerUserId))
    .where(isNotNull(giveaways.winnerUserId))
    .orderBy(desc(giveaways.endsAt))
    .limit(limit);
  // đếm số bài mỗi giveaway
  const out: PastGiveaway[] = [];
  for (const r of rows) {
    const entries = await getEntries(r.id);
    out.push({ ...r, entryCount: entries.length });
  }
  return out;
}

export async function createGiveaway(p: {
  domainName: string;
  title?: string | null;
  startsAt?: Date;
  endsAt: Date;
}): Promise<number> {
  const db = getDb();
  const rows = await db
    .insert(giveaways)
    .values({
      domainName: p.domainName,
      title: p.title ?? null,
      startsAt: p.startsAt ?? new Date(),
      endsAt: p.endsAt,
    })
    .returning({ id: giveaways.id });
  return rows[0]!.id;
}

/** Owner sửa giveaway (domain / tiêu đề / hạn). */
export async function updateGiveaway(
  id: number,
  p: { domainName?: string; title?: string | null; endsAt?: Date },
): Promise<void> {
  const db = getDb();
  const set: Record<string, unknown> = {};
  if (p.domainName !== undefined) set.domainName = p.domainName;
  if (p.title !== undefined) set.title = p.title;
  if (p.endsAt !== undefined) set.endsAt = p.endsAt;
  if (Object.keys(set).length === 0) return;
  await db.update(giveaways).set(set).where(eq(giveaways.id, id));
}

/** Owner huỷ giveaway (cascade xoá bài dự thi). */
export async function deleteGiveaway(id: number): Promise<void> {
  const db = getDb();
  await db.delete(giveaways).where(eq(giveaways.id, id));
}

/** User gửi/sửa ý tưởng (1 bài / user / giveaway). */
export async function enterGiveaway(giveawayId: number, userId: string, idea: string): Promise<void> {
  const db = getDb();
  await db
    .insert(giveawayEntries)
    .values({ giveawayId, userId, idea })
    .onConflictDoUpdate({
      target: [giveawayEntries.giveawayId, giveawayEntries.userId],
      set: { idea, createdAt: new Date() },
    });
}

/** Owner chọn người thắng → lưu winner + snapshot ý tưởng. */
export async function pickWinner(giveawayId: number, userId: string): Promise<boolean> {
  const db = getDb();
  const idea = await getUserEntry(giveawayId, userId);
  if (idea == null) return false; // user này không có bài
  await db
    .update(giveaways)
    .set({ winnerUserId: userId, winnerIdea: idea })
    .where(eq(giveaways.id, giveawayId));
  return true;
}
