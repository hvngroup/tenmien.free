import { and, desc, eq, isNull, isNotNull } from 'drizzle-orm';
import { getDb } from './client';
import { giveaways, giveawayEntries, users } from './schema';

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

/** Các bài dự thi của 1 giveaway (kèm email để hiển thị tên ẩn). */
export async function getEntries(giveawayId: number): Promise<GiveawayEntry[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: giveawayEntries.id,
      userId: giveawayEntries.userId,
      email: users.email,
      idea: giveawayEntries.idea,
      createdAt: giveawayEntries.createdAt,
    })
    .from(giveawayEntries)
    .innerJoin(users, eq(users.id, giveawayEntries.userId))
    .where(eq(giveawayEntries.giveawayId, giveawayId))
    .orderBy(desc(giveawayEntries.createdAt));
  return rows;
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
