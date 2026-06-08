# VNDrop

Theo dõi & săn tên miền `.vn` được giải phóng từ VNNIC (tenmien.vn).

Lõi (sau lật phễu ở /plan-ceo-review): **alert riêng theo watchlist + assisted-register**;
feed công khai là teaser. Xem design doc: `~/.gstack/projects/claude/rhum-main-design-20260608-093126.md`.

## Trạng thái

- [x] **Poller** — kéo tên miền giải phóng qua Playwright headless (browser thật, vì
  tenmien.vn WAF chặn curl/XHR-replay). Lấy dữ liệu có cấu trúc qua DataTable API của trang.
- [ ] DB (Postgres): `domains` + `domain_events` + `scores`
- [ ] Scoring engine (length / age / tld / dictionary từ-có-nghĩa)
- [ ] Auth (email magic link) + watchlist + alert-matcher
- [ ] Assisted-register deep-link
- [ ] Feed công khai (teaser) + Telegram/RSS

## Chạy thử poller

```bash
bun install
bunx playwright install chromium
bun run poll            # kéo domain mới nhất hôm nay, in ra
bun run poll 124200     # chỉ lấy id > 124200 (high-water mark)
```

## Kiến trúc

- Poller chạy trên Mac qua launchd (IP dân dụng, tránh WAF block — như shopeeflow-scraper).
- DB Postgres managed (Neon/Supabase). Feed Next.js trên Vercel đọc cùng DB.
- Extraction: Playwright điều khiển DataTable API của tenmien.vn (`#withdrawn-domains` =
  hôm nay, `#withdrawn-domains-all` = 30 ngày). Field: `id`, `domainName`, `domainLabel`,
  `sldName`, `domainType`, `deletedDate`, `creationTime`, `domainAge`.
