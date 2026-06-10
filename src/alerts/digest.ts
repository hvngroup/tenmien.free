import { eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { aiAlerts, users } from '../db/schema';
import { listDomains, type FeedFilter } from '../db/queries';
import { sendEmail } from './email';

/**
 * Digest HÀNG NGÀY của cảnh báo AI: với mỗi user có alert, gửi top 10 domain khớp
 * (ưu tiên brandability AI) qua email. Cần RESEND_API_KEY.
 */
export async function runDigest(): Promise<{ sent: number; failed: number }> {
  if (!process.env.RESEND_API_KEY) return { sent: 0, failed: 0 };
  const db = getDb();
  const rows = await db
    .select({
      userId: aiAlerts.userId,
      email: users.email,
      description: aiAlerts.description,
      filter: aiAlerts.filter,
    })
    .from(aiAlerts)
    .innerJoin(users, eq(users.id, aiAlerts.userId));

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    const top = await listDomains({ ...(r.filter as FeedFilter), limit: 10 });
    if (!top.length) continue;
    const items = top
      .map((d, i) => {
        const b = d.aiBrandability ?? d.score;
        return `<tr><td style="padding:7px 12px;border-bottom:1px solid #f0dbb0">${i + 1}. <b>${d.name}</b></td><td style="padding:7px 12px;border-bottom:1px solid #f0dbb0;color:#e4002b;font-weight:700">${b}${d.aiBrandability != null ? ' ✦' : ''}</td></tr>`;
      })
      .join('');
    const html =
      `<div style="font-family:system-ui,sans-serif;color:#3a2614">` +
      `<h2 style="color:#e4002b;margin:0 0 6px">tênmiềnfree<span style="color:#f5a300">.vn</span></h2>` +
      `<p>Top ${top.length} tên miền khớp cảnh báo "<b>${r.description}</b>" hôm nay:</p>` +
      `<table style="border-collapse:collapse;width:100%">${items}</table>` +
      `<p style="margin-top:14px"><a href="https://tenmienfree.vn" style="color:#e4002b">Xem thêm trên tênmiềnfree.vn →</a></p>` +
      `</div>`;
    try {
      const ok = await sendEmail(r.email, '[tênmiềnfree.vn] Top 10 tên miền cho bạn hôm nay', html);
      ok ? (sent += 1) : (failed += 1);
      await db.update(aiAlerts).set({ lastSentAt: new Date() }).where(eq(aiAlerts.userId, r.userId));
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}
