import { pollOnce } from './poll';
import { deliverTelegram } from '../alerts/telegram';
import { deliverEmail } from '../alerts/email';
import { closeDb } from '../db/client';

/**
 * Một "tick" chạy bởi launchd theo lịch (xem scripts/com.vndrop.poller.plist):
 *   poll today → match watchlist → queue → gửi Telegram pending.
 *   bun run src/poller/tick.ts
 */
async function main() {
  const ts = new Date().toISOString();
  const r = await pollOnce('today');
  const tg = process.env.TELEGRAM_BOT_TOKEN ? await deliverTelegram() : { sent: 0, failed: 0 };
  const em = process.env.RESEND_API_KEY ? await deliverEmail() : { sent: 0, failed: 0 };
  console.log(
    `[tick ${ts}] fetched=${r.fetched} new=${r.newDomains.length} queued=${r.queued} ` +
      `tg=${tg.sent}/${tg.failed} email=${em.sent}/${em.failed}`,
  );
}

main()
  .catch((e) => {
    console.error('[tick] FAILED:', e);
    process.exitCode = 1;
  })
  .finally(closeDb);
