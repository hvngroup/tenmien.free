import { and, eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { notifications, subscriptions, users, scores } from '../db/schema';

function resendKey(): string {
  const k = process.env.RESEND_API_KEY;
  if (!k) throw new Error('RESEND_API_KEY chưa set');
  return k;
}
const FROM = process.env.EMAIL_FROM ?? 'tenmienfree.vn <alerts@tenmienfree.vn>';

/** Gửi 1 email qua Resend. Trả về ok. */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: FROM, to, subject, html }),
  });
  return res.ok;
}

/**
 * Gửi notification email đang pending → mark sent/failed. Idempotent (chỉ pending→sent).
 * Đối xứng với deliverTelegram.
 */
export async function deliverEmail(): Promise<{ sent: number; failed: number }> {
  const db = getDb();
  const rows = await db
    .select({
      id: notifications.id,
      domainName: notifications.domainName,
      email: users.email,
      score: scores.score,
    })
    .from(notifications)
    .innerJoin(subscriptions, eq(subscriptions.id, notifications.subscriptionId))
    .innerJoin(users, eq(users.id, subscriptions.userId))
    .innerJoin(scores, eq(scores.name, notifications.domainName))
    .where(and(eq(notifications.channel, 'email'), eq(notifications.status, 'pending')));

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    const html =
      `<p><b>${r.domainName}</b> vừa được giải phóng · điểm <b>${r.score}</b></p>` +
      `<p><a href="https://tenmien.vn/dang-ky-ten-mien">Đăng ký tại tenmien.vn →</a></p>`;
    try {
      const ok = await sendEmail(r.email, `[tenmienfree.vn] ${r.domainName} vừa giải phóng`, html);
      await db
        .update(notifications)
        .set({ status: ok ? 'sent' : 'failed', sentAt: new Date() })
        .where(eq(notifications.id, r.id));
      ok ? sent++ : failed++;
    } catch {
      await db.update(notifications).set({ status: 'failed' }).where(eq(notifications.id, r.id));
      failed++;
    }
  }
  return { sent, failed };
}
