import { eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { watchlists, users } from '../db/schema';
import { watchlistTop, type Watchlist } from '../db/lists';
import { sendEmail } from './email';
import { digestEmailHtml } from './template';
import type { FeedFilter } from '../db/queries';

/**
 * Digest HÀNG NGÀY: mỗi user có 1 watchlist được chọn (alert_enabled) → gửi top 10
 * domain của watchlist đó qua email (template cartoon). Cần RESEND_API_KEY.
 */
export async function runDigest(): Promise<{ sent: number; failed: number }> {
  if (!process.env.RESEND_API_KEY) return { sent: 0, failed: 0 };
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
  for (const r of rows) {
    const wl: Watchlist = { id: r.id, label: r.label, type: r.type, filter: (r.filter as FeedFilter) ?? null, alertEnabled: true };
    const top = await watchlistTop(r.userId, wl, 10);
    if (!top.length) continue;
    const html = digestEmailHtml(wl.label, top);
    try {
      const ok = await sendEmail(r.email, `[tênmiền.free] Top ${top.length} "${wl.label}" hôm nay`, html);
      ok ? (sent += 1) : (failed += 1);
      await db.update(watchlists).set({ lastSentAt: new Date() }).where(eq(watchlists.id, r.id));
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}
