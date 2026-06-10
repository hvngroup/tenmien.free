import { and, eq, gt } from 'drizzle-orm';
import { getDb } from '../db/client';
import { watchlists, users, digestSent } from '../db/schema';
import { watchlistTop, type Watchlist } from '../db/lists';
import { getAnalysis } from '../db/analysis';
import { sendEmail } from './email';
import { digestEmailHtml, type DigestItem } from './template';
import type { FeedFilter } from '../db/queries';

const DIGEST_COUNT = 3;
const MIN_AI = 60; // không gửi domain điểm AI dưới 60
const DEDUP_DAYS = 30; // không gửi trùng trong 30 ngày

/**
 * Digest hằng ngày (tick sau batch AI). Cho watchlist được chọn nhận email:
 * lấy domain xếp hạng có điểm AI ≥60, BỎ domain đã gửi trong 30 ngày, gửi 3 cái tiếp theo
 * (kèm phân tích AI). Hết domain mới → không gửi.
 */
export async function runDigest(): Promise<{ sent: number; failed: number; skipped: number }> {
  if (!process.env.RESEND_API_KEY) return { sent: 0, failed: 0, skipped: 0 };
  const db = getDb();
  const rows = await db
    .select({
      id: watchlists.id,
      slug: watchlists.slug,
      userId: watchlists.userId,
      label: watchlists.label,
      type: watchlists.type,
      filter: watchlists.filter,
      email: users.email,
    })
    .from(watchlists)
    .innerJoin(users, eq(users.id, watchlists.userId))
    .where(eq(watchlists.alertEnabled, 1));

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const cutoff = new Date(Date.now() - DEDUP_DAYS * 86_400_000);

  for (const r of rows) {
    const wl: Watchlist = { id: r.id, slug: r.slug, userId: r.userId, label: r.label, type: r.type, filter: (r.filter as FeedFilter) ?? null, alertEnabled: true };
    // pool xếp hạng, lọc điểm AI ≥ 60
    const pool = (await watchlistTop(r.userId, wl, 60)).filter((d) => (d.aiBrandability ?? 0) >= MIN_AI);
    if (!pool.length) {
      skipped += 1;
      continue;
    }
    // domain đã gửi trong 30 ngày
    const sentRows = await db
      .select({ name: digestSent.domainName })
      .from(digestSent)
      .where(and(eq(digestSent.watchlistId, r.id), gt(digestSent.sentAt, cutoff)));
    const recent = new Set(sentRows.map((x) => x.name));
    const fresh = pool.filter((d) => !recent.has(d.name)).slice(0, DIGEST_COUNT);
    if (!fresh.length) {
      skipped += 1; // hết domain chưa gửi → không gửi
      continue;
    }

    const analyses = await Promise.all(fresh.map((d) => getAnalysis(d.name).catch(() => null)));
    const items: DigestItem[] = fresh.map((row, i) => ({ row, analysis: analyses[i] ?? null }));
    const html = digestEmailHtml(wl.label, items);
    try {
      const ok = await sendEmail(r.email, `[tênmiền.free] ${fresh.length} tên miền · ${wl.label}`, html);
      ok ? (sent += 1) : (failed += 1);
      if (ok) {
        const now = new Date();
        await db
          .insert(digestSent)
          .values(fresh.map((d) => ({ watchlistId: r.id, domainName: d.name, sentAt: now })))
          .onConflictDoUpdate({ target: [digestSent.watchlistId, digestSent.domainName], set: { sentAt: now } });
        await db.update(watchlists).set({ lastSentAt: now }).where(eq(watchlists.id, r.id));
      }
    } catch {
      failed += 1;
    }
  }
  return { sent, failed, skipped };
}
