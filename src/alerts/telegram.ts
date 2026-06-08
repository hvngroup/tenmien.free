import { and, eq, isNotNull } from 'drizzle-orm';
import { getDb } from '../db/client';
import { notifications, subscriptions, users, domains, scores } from '../db/schema';

/** Token đọc qua hàm (không const lúc load) — env-at-module-load learning. */
function botToken(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error('TELEGRAM_BOT_TOKEN chưa set');
  return t;
}

/** Gửi 1 message qua Telegram Bot API. Trả về ok. */
export async function sendTelegramMessage(chatId: string, text: string): Promise<boolean> {
  const res = await fetch(`https://api.telegram.org/bot${botToken()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  return res.ok;
}

/**
 * Đọc notification telegram đang pending (user có chat_id) → gửi → đánh dấu sent/failed.
 * Idempotent ở tầng matcher (unique); ở đây chỉ chuyển pending→sent, chạy lại không gửi lại.
 */
export async function deliverTelegram(): Promise<{ sent: number; failed: number }> {
  const db = getDb();
  const rows = await db
    .select({
      id: notifications.id,
      domainName: notifications.domainName,
      chatId: users.telegramChatId,
      score: scores.score,
    })
    .from(notifications)
    .innerJoin(subscriptions, eq(subscriptions.id, notifications.subscriptionId))
    .innerJoin(users, eq(users.id, subscriptions.userId))
    .innerJoin(scores, eq(scores.name, notifications.domainName))
    .where(
      and(
        eq(notifications.channel, 'telegram'),
        eq(notifications.status, 'pending'),
        isNotNull(users.telegramChatId),
      ),
    );

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    const text =
      `🔔 <b>${r.domainName}</b> vừa giải phóng · điểm ${r.score}\n` +
      `Đăng ký: https://tenmien.vn/dang-ky-ten-mien`;
    try {
      const ok = await sendTelegramMessage(r.chatId!, text);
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
