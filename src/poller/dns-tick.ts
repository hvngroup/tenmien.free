import { runDnsCheck } from '../alerts/dnscheck';
import { closeDb } from '../db/client';

/**
 * Job DNS check — launchd chạy MỖI 30 PHÚT (xem scripts/com.vndrop.dnscheck.plist).
 * Refresh trạng thái đã-đăng-ký-chưa cho các domain đang 'freed' → feed hiện sẵn.
 *   bun run src/poller/dns-tick.ts
 */
async function main() {
  const ts = new Date().toISOString();
  // limit cao để phủ hết tập (~15k); ưu tiên cái lâu chưa check nhất (oldest-first).
  const r = await runDnsCheck({ limit: 20000, concurrency: 30 });
  console.log(`[dns-tick ${ts}] checked=${r.checked} taken=${r.taken} available=${r.available}`);
}

main()
  .catch((e) => {
    console.error('[dns-tick] FAILED:', e);
    process.exitCode = 1;
  })
  .finally(closeDb);
