# TODOS — tênmiền.free

Growth-loop backlog (from /plan-ceo-review 2026-06-10, free-data-tool path).

## Theo dõi (đang chạy, chờ dữ liệu)
- [ ] Funnel: xem Vercel Analytics 2-4 tuần → traffic source split + activation
      + watchlist conversion (events đã live từ 2026-06-10)
- [ ] Feed ranking: .vn-only rerank đẩy mọi .vn lên trên .com.vn heuristic cao —
      xem feed thật vài hôm, nếu .com.vn đẹp bị dìm quá → coalesce(ai, score)
      cho default sort
- [ ] SEO: theo dõi Google Search Console sau khi submit sitemap
      (https://tenmien.free/sitemap.xml) — index coverage + query nào landing

## Việc thủ công còn lại (cần tài khoản/quyết định của owner)
- [ ] (Tùy chọn) HEARTBEAT_URL ngoài (healthchecks.io) — dead-man độc lập thứ 2;
      hiện đã có Vercel Cron /api/health/poller (email nếu poll im >26h)
- [ ] (Tùy chọn) CRON_SECRET trên Vercel env để khóa /api/health/poller
- [ ] Submit sitemap lên Google Search Console + Bing Webmaster
- [ ] Seed OG card vào FB groups / Zalo / forum domainer VN (distribution P3)

## Completed
- [x] **P1 Funnel instrumentation** — @vercel/analytics + events search_run /
      analyze_clicked / watchlist_created / digest_optin / giveaway_entered /
      domain_shared — *2026-06-10 → 12*
- [x] **P2 Programmatic SEO** — /d/[name] ISR + meta/OG/canonical + schema.org,
      /ngay/[date] + /duoi/[tld], sitemap 15.6k URL, robots.txt, internal links
      từ feed + related domains — *2026-06-12*
- [x] **P2 Watchlist login friction** — anonymous watchlist (localStorage) ở
      /watchlist không cần login; digest opt-in 1 bước (email → mã 8 số → tự
      migrate list + bật alert) — *2026-06-12*
- [x] **P3 Distribution OG card** — OG image động /d/[name]/og (đỏ-vàng, điểm +
      trạng thái) + ShareButton (native share / copy, track domain_shared) —
      *2026-06-12*
- [x] **Pipeline hardening A1** — notifyOwner (tick crash + fetched=0 batch sáng
      → email) + dead-man /api/health/poller qua Vercel Cron 14:00 VN — *2026-06-12*
- [x] **Pipeline hardening A2** — lần chạy thứ 2 07:00 CDT (=19:00 VN), launchd
      chạy bù khi thức — *2026-06-12*
- [x] **Pipeline hardening A3** — rerank cửa sổ 48h thay vì hôm-nay, .vn về sau
      không kẹt heuristic — *2026-06-12*
- [x] **Q1** — guard localhost DRY về src/test/local-db.ts — *2026-06-12*
- [x] **T1** — test topUnscored (lọc + thứ tự + limit) — *2026-06-12*
