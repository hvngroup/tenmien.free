import { eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { watchlists, users, digestSent } from '../db/schema';
import { watchlistTop, type Watchlist } from '../db/lists';
import { sendEmail } from './email';
import { digestEmailHtml } from './template';
import type { FeedFilter } from '../db/queries';

/**
 * Digest hằng ngày (chạy trong tick sau batch AI). Với watchlist được chọn nhận email:
 * lấy top, LỌC BỎ domain đã gửi (bảng digest_sent) → chỉ gửi domain MỚI. Không có
 * domain mới → KHÔNG gửi (tránh gửi list y hệt mỗi ngày). Cần RESEND_API_KEY.
 */
export async function runDigest(): Promise<{ sent: number; failed: number; skipped: number }> {
  if (!process.env.RESEND_API_KEY) return { sent: 0, failed: 0, skipped: 0 };
  const db = getDb();
  const rows = await db
    .select({
      id: watchlists.id,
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
  for (const r of rows) {
    const wl: Watchlist = { id: r.id, label: r.label, type: r.type, filter: (r.filter as FeedFilter) ?? null, alertEnabled: true };
    const top = await watchlistTop(r.userId, wl, 10);
    if (!top.length) {
      skipped += 1;
      continue;
    }
    const sentRows = await db.select({ name: digestSent.domainName }).from(digestSent).where(eq(digestSent.watchlistId, r.id));
    const sentSet = new Set(sentRows.map((x) => x.name));
    const fresh = top.filter((d) => !sentSet.has(d.name));
    if (!fresh.length) {
      skipped += 1; // không có domain mới → bỏ qua
      continue;
    }
    const html = digestEmailHtml(wl.label, fresh);
    try {
      const ok = await sendEmail(r.email, `[tênmiền.free] ${fresh.length} tên miền mới · ${wl.label}`, html);
      ok ? (sent += 1) : (failed += 1);
      if (ok) {
        await db
          .insert(digestSent)
          .values(fresh.map((d) => ({ watchlistId: r.id, domainName: d.name })))
          .onConflictDoNothing();
        await db.update(watchlists).set({ lastSentAt: new Date() }).where(eq(watchlists.id, r.id));
      }
    } catch {
      failed += 1;
    }
  }
  return { sent, failed, skipped };
}
