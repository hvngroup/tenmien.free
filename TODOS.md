# TODOS — tênmiền.free

Growth-loop backlog (from /plan-ceo-review 2026-06-10, free-data-tool path).

## P1 — Instrument the funnel (ACCEPTED, do now)
Vercel Web Analytics + custom events so we can see the growth loop.
- [ ] Add `@vercel/analytics` (<Analytics/> in app/layout.tsx)
- [ ] Events: `search_run` (check + feed search), `analyze_clicked` (✦ AI),
      `watchlist_created`, `digest_optin`
- [ ] Watch 2-4 weeks → traffic source split + activation + watchlist conversion

## P2 — Programmatic SEO (DEFERRED — gated on data)
Gate: build only if search ≥15% of traffic OR /check Google-landings non-trivial.
- Per-domain indexable ISR page (/d/{ten}.vn) with meta/OG + schema.org
- Daily / category / TLD list pages, statically rendered
- sitemap.xml + robots; drop blanket `force-dynamic` where it blocks indexing
Why: 15.8k domains + a daily freed stream = programmatic-SEO goldmine; VN domainers
Google "tên miền .vn vừa giải phóng".

## P2 — Remove watchlist login friction (DEFERRED — gated on conversion metric)
First-timers must OTP-login to save → retention loop never starts for most.
- Anonymous watchlist (localStorage) that converts to account on digest opt-in
- Email-only digest opt-in (no full login)
Confirm with the watchlist-conversion number before building.

## P3 — Distribution
- Shareable "look at this domain" OG card → seed VN domainer FB groups / Zalo / forums

## Poller pipeline hardening (from /plan-eng-review 2026-06-11)
Gốc của "scrape trượt 09–11/06 mà không ai biết". Đã hoãn, ghi lại để xử lý sau.

### P1 — A1: Pipeline mù về thất bại (lỗ hổng lớn nhất)
- [ ] Set `HEARTBEAT_URL` (healthchecks.io free) trong plist + .env.local.
      poll.ts:27 đã có sẵn code ping — chỉ thiếu env → đang là dead code.
      Ping khi thành công; im lặng quá hạn = service báo SMS/email cho mình.
Why: tick fail / fetched=0 chỉ vào poller.err.log, không ai đọc. Tuần này mất
3 ngày dữ liệu, phát hiện bằng mắt chứ không phải hệ thống tự báo.

### P2 — A2: Lịch 1-lần-07:00 nằm đúng mép roll nguồn
- [ ] Thêm lần chạy thứ 2 ~12:00 VN (StartCalendarInterval nhận mảng giờ) làm
      lưới an toàn nếu tenmien.vn roll bảng 'today' sau 07:00. Digest vẫn 1 lần
      nhờ dedup 30 ngày. (Hoặc đổi scrape sang bảng last30 — không sót dù timing.)
Why: quan sát nguồn roll giữa 06:00–07:17 VN; 07:00 vẫn trong cửa sổ → ngày nào
roll lúc 07:05 là tick fetched=0, không có lần 2 cứu.

### P2 — A3: .vn về sau giờ chạy = mất AI vĩnh viễn
- [ ] rerank-claude.ts lọc `freed hôm nay (VN)` + `tldType='vn'`. .vn freed sau
      lần chạy 07:00 → hôm sau không "hôm nay" → kẹt heuristic mãi. Cân nhắc:
      lần chạy thứ 2 (A2) vớt; HOẶC rerank "top unscored .vn" trong 48h thay vì
      chỉ "hôm nay".

### P3 — Q1: DRY guard localhost copy-paste 6 lần
- [ ] Rút `const hasDb = /localhost|127\.0\.0\.1/.test(DATABASE_URL)` (6 file test,
      commit 207a2b3) về 1 helper `src/test/requireLocalDb.ts`. File test thứ 7
      quên guard = lại nguy cơ TRUNCATE prod.

### P3 — T1: Logic mới chưa có test
- [ ] Test `topUnscored` (rerank-claude.ts): seed 1 .vn hôm nay + 1 .com.vn hôm
      nay + 1 .vn hôm qua → chỉ .vn-hôm-nay trả về. Chống regress lọc sai.

### Theo dõi — P1: .vn-only rerank đổi thứ hạng feed mặc định
- [ ] Feed sort `ai_brandability desc nulls last` → mọi .vn (kể cả AI 40) xếp
      TRÊN mọi .com.vn/.io.vn heuristic 90. Xem feed thật vài hôm: .com.vn đẹp có
      bị dìm quá không? Nếu có → cân nhắc coalesce(ai, score) cho cả default sort.
