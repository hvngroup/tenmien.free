import { pollOnce } from './poll';
import { deliverTelegram } from '../alerts/telegram';
import { deliverEmail } from '../alerts/email';
import { rerankTop } from '../ai/rerank';
import { rerankViaClaude } from './rerank-claude';
import { runDnsCheck } from '../alerts/dnscheck';
import { runDigest } from '../alerts/digest';
import { notifyOwner } from '../alerts/ops';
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
  // A1: fetched=0 ở BATCH SÁNG VN (19:00 local CDT) là dấu hiệu kinh điển "nguồn roll sau
  // giờ chạy" (đã mất 3 ngày dữ liệu vì nó trôi im lặng) — báo owner. Batch chiều (19:00 VN)
  // fetched=0 là bình thường (không có gì mới từ sáng) nên không báo, khỏi spam.
  const isMorningVnBatch = new Date().getHours() >= 17 && new Date().getHours() <= 21;
  if (r.fetched === 0 && isMorningVnBatch) {
    await notifyOwner(
      'tick fetched=0 — kiểm tra nguồn',
      `<p>Tick ${ts} kéo về <b>0 dòng mới</b> từ bảng today của tenmien.vn.</p>
       <p>Khả năng: nguồn chưa roll sang ngày mới (chạy lại sau vài giờ sẽ vớt), hoặc WAF chặn.
       Xem <code>poller.log</code> / chạy tay <code>bun run src/poller/poll.ts today</code>.</p>`,
    );
  }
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
  .catch(async (e) => {
    console.error('[tick] FAILED:', e);
    process.exitCode = 1;
    // A1: crash phải la lên, không chỉ ghi log không ai đọc
    const msg = e instanceof Error ? e.message : String(e);
    await notifyOwner(
      'tick CRASH',
      `<p>Tick poller crash lúc ${new Date().toISOString()}:</p><pre>${msg.slice(0, 800)}</pre>
       <p>Xem <code>poller.err.log</code> trên Mac.</p>`,
    );
  })
  .finally(closeDb);
