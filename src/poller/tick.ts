import { pollOnce } from './poll';
import { deliverTelegram } from '../alerts/telegram';
import { deliverEmail } from '../alerts/email';
import { rerankTop } from '../ai/rerank';
import { rerankViaClaude } from './rerank-claude';
import { runDnsCheck } from '../alerts/dnscheck';
import { runDigest } from '../alerts/digest';
import { closeDb } from '../db/client';

/**
 * Một "tick" chạy bởi launchd MỖI NGÀY 07:00 VN (xem scripts/com.vndrop.poller.plist):
 *   1. poll bảng 'today' tenmien.vn → persist + CHẤM HEURISTIC (trong persist) + queue alert
 *   2. DNS check domain mới (taken/free) ngay
 *   3. gửi alert tức thời đã queue (Telegram + Email watchlist)
 *   4. AI rerank: chấm HẾT .vn gốc freed hôm nay qua Claude Code subscription (0đ API)
 *   5. digest: email top AI≥60 cho watchlist bật alert (dedup 30 ngày)
 *   Rerank (4) TRƯỚC digest (5) vì digest lọc AI≥60 → .vn hôm nay phải có điểm AI trước.
 *   bun run src/poller/tick.ts
 */
async function main() {
  const ts = new Date().toISOString();
  const r = await pollOnce('today');
  // check DNS (đã-đăng-ký-chưa) cho domain MỚI ngay sau scrape — domain mới có dns_checked_at=null
  // nên runDnsCheck (nulls-first) check đúng chúng trước; feed hiện trạng thái taken/free luôn.
  const dns = r.newDomains.length
    ? await runDnsCheck({ limit: r.newDomains.length, concurrency: 30 }).catch(() => ({ checked: 0, taken: 0, available: 0 }))
    : { checked: 0, taken: 0, available: 0 };
  const tg = process.env.TELEGRAM_BOT_TOKEN ? await deliverTelegram() : { sent: 0, failed: 0 };
  const em = process.env.RESEND_API_KEY ? await deliverEmail() : { sent: 0, failed: 0 };
  // chấm brandability cho TẤT CẢ .vn gốc freed hôm nay (chưa-AI): ưu tiên Claude Code CLI
  // (subscription, 0đ API); 2000 = trần an toàn. CLI lỗi/chưa `claude login` (trả -1) →
  // fallback API rerank CHỈ .vn mới (cần ANTHROPIC_API_KEY + credit).
  let reranked = await rerankViaClaude(2000);
  if (reranked < 0) {
    const newVn = r.newDomains.filter((d) => d.sldName === 'vn').map((d) => d.domainName);
    reranked = newVn.length ? await rerankTop(2000, newVn).catch(() => 0) : 0;
  }
  // digest cảnh báo AI hàng ngày (top 10 qua email)
  const dg = process.env.RESEND_API_KEY
    ? await runDigest().catch(() => ({ sent: 0, failed: 0, skipped: 0 }))
    : { sent: 0, failed: 0, skipped: 0 };
  console.log(
    `[tick ${ts}] fetched=${r.fetched} new=${r.newDomains.length} queued=${r.queued} ` +
      `dns=${dns.checked}(${dns.taken}taken/${dns.available}free) ` +
      `tg=${tg.sent}/${tg.failed} email=${em.sent}/${em.failed} reranked=${reranked} digest=${dg.sent}sent/${dg.skipped}skip`,
  );
}

main()
  .catch((e) => {
    console.error('[tick] FAILED:', e);
    process.exitCode = 1;
  })
  .finally(closeDb);
