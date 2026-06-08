import { pollOnce } from './poll';
import { deliverTelegram } from '../alerts/telegram';
import { closeDb } from '../db/client';

/**
 * Một "tick" chạy bởi launchd theo lịch (xem scripts/com.vndrop.poller.plist):
 *   poll today → match watchlist → queue → gửi Telegram pending.
 *   bun run src/poller/tick.ts
 */
async function main() {
  const ts = new Date().toISOString();
  const r = await pollOnce('today');
  let delivered = { sent: 0, failed: 0 };
  if (process.env.TELEGRAM_BOT_TOKEN) {
    delivered = await deliverTelegram();
  }
  console.log(
    `[tick ${ts}] fetched=${r.fetched} new=${r.newDomains.length} queued=${r.queued} ` +
      `tg.sent=${delivered.sent} tg.failed=${delivered.failed}`,
  );
}

main()
  .catch((e) => {
    console.error('[tick] FAILED:', e);
    process.exitCode = 1;
  })
  .finally(closeDb);
