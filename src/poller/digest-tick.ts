import { runDigest } from '../alerts/digest';
import { notifyOwner } from '../alerts/ops';
import { closeDb } from '../db/client';

/**
 * Job DIGEST — launchd chạy MỖI NGÀY 1 LẦN lúc 08:00 SÁNG GIỜ VN (= 20:00 CDT),
 * tách khỏi poller tick để KHÔNG gửi 2 lần/ngày. Chạy sau batch scrape+rerank sáng
 * (07:00 VN) 1 tiếng → .vn mới đã có điểm AI để vào digest.
 *   bun run src/poller/digest-tick.ts   (cần RESEND_API_KEY)
 */
async function main() {
  const ts = new Date().toISOString();
  const dg = process.env.RESEND_API_KEY
    ? await runDigest()
    : { sent: 0, failed: 0, skipped: 0 };
  console.log(`[digest ${ts}] sent=${dg.sent} failed=${dg.failed} skipped=${dg.skipped}`);
}

main()
  .catch(async (e) => {
    console.error('[digest] FAILED:', e);
    process.exitCode = 1;
    const msg = e instanceof Error ? e.message : String(e);
    await notifyOwner('digest CRASH', `<pre>${msg.slice(0, 600)}</pre>`);
  })
  .finally(closeDb);
