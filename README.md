# tênmiền.free (VNDrop)

Theo dõi & săn tên miền `.vn` vừa được giải phóng từ VNNIC. Web: <https://tenmien.free>.

Mỗi ngày poll danh sách tên miền `.vn` hết hạn → chấm điểm heuristic + brandability bằng
AI → check DNS còn-trống/đã-đăng-ký → feed công khai + watchlist nhận email digest + trang
SEO từng domain. Mã nguồn mở (MIT).

## Tính năng

- **Poller** — kéo tên miền giải phóng qua Playwright headless (browser thật, vì nguồn có WAF
  chặn curl). Dữ liệu có cấu trúc qua DataTable API.
- **Chấm điểm** — heuristic (độ dài / tuổi / đuôi / từ-có-nghĩa) + brandability AI (phân tích
  nghĩa, ngành, định giá, có-nên-mua).
- **DNS check** — còn trống / đã đăng ký lại.
- **Auth** (OTP email) + **watchlist** + **email digest** hằng ngày theo bộ lọc đã lưu.
- **Feed công khai** + bộ lọc (thời gian / trạng thái / đuôi / điểm / tuổi) + tìm kiếm AI.
- **Programmatic SEO** — trang `/d/[domain]`, `/ngay/[date]`, `/duoi/[tld]`, `/nganh/[ngành]`,
  sitemap.
- **Giveaway** hằng tuần + upvote ý tưởng.

## Tech stack

Next.js 16 (App Router) · Drizzle ORM + Postgres (Supabase) · Playwright · Claude API.
Feed deploy Vercel; poller chạy launchd trên máy có IP dân dụng (tránh WAF).

## Chạy local

```bash
bun install
bunx playwright install chromium
cp .env.example .env.local   # điền Supabase + (tuỳ chọn) các key API
bun run dev                  # web Next.js
bun run poll                 # kéo domain mới nhất hôm nay, in ra
bun test
```

Secret để trong `.env.local` (đã gitignore). Xem `.env.example` cho danh sách biến.

## Kiến trúc

- Poller chạy trên Mac qua launchd (IP dân dụng, tránh WAF block — như shopeeflow-scraper).
- DB Postgres managed (Neon/Supabase). Feed Next.js trên Vercel đọc cùng DB.
- Extraction: Playwright điều khiển DataTable API của tenmien.vn (`#withdrawn-domains` =
  hôm nay, `#withdrawn-domains-all` = 30 ngày). Field: `id`, `domainName`, `domainLabel`,
  `sldName`, `domainType`, `deletedDate`, `creationTime`, `domainAge`.

## License

[MIT](LICENSE) © rhumphan
