# Tóm tắt tính năng — tênmiền.free (VNDrop)

> Nền tảng theo dõi & săn tên miền `.vn` vừa được VNNIC giải phóng (free): poll dữ liệu
> hằng ngày → chấm điểm heuristic + AI → kiểm tra DNS còn trống/đã đăng ký → feed công khai,
> watchlist + email digest, và bộ trang SEO tự sinh cho từng tên miền.
>
> Tech stack: **Next.js 16** (App Router) · **Drizzle ORM + Postgres** (Supabase) ·
> **Playwright** (poller) · **Claude API / Claude Code** (AI). Feed deploy trên Vercel;
> poller chạy launchd trên máy IP dân dụng (tránh WAF). Mã nguồn mở (MIT).

---

## 1. Thu thập dữ liệu — Poller

- **Kéo tên miền giải phóng từ tenmien.vn/VNNIC** bằng Playwright (Chromium headless). Dùng
  browser thật vì nguồn có WAF chặn mọi request `curl`/XHR-replay (fingerprint TLS/HTTP2).
- **Lấy dữ liệu có cấu trúc** qua DataTable API có sẵn của trang (không scrape DOM thô):
  `domainName`, `label`, `sldName`, `domainType`, `deletedDate`, `domainAge`.
- **Poll incremental theo high-water mark** (`source_id`): chỉ lấy dòng mới hơn lần poll trước,
  có trần `maxRows` chống cold-start kéo vô hạn. Phân trang ổn định (sort theo `domainName`).
- **Hai bảng nguồn:** `today` (hôm nay) và `last30` (30 ngày) → poll riêng từng bảng.
- **Vòng đời trạng thái domain:** `freed` → `aged` → `gone`; chỉ sự kiện free MỚI mới kích hoạt
  alert. Bảng `domain_events` lưu lịch sử free/gone (tích ground-truth tốc độ freed→gone).
- **Job định kỳ qua launchd:**
  - *Poll list* — chạy mỗi ngày (batch theo ngày của VNNIC), kèm chạy bù khi máy thức.
  - *DNS check* — chạy mỗi 30 phút.
  - *Digest* — job riêng 1 lần/ngày lúc 8h sáng giờ VN.

## 2. Chấm điểm — Heuristic + AI

- **Chấm điểm heuristic (0–100), hàm thuần dễ test** dựa trên:
  - Độ dài nhãn (chỉ tính điểm khi tên **phát âm được**).
  - Có nghĩa: nhận diện từ tiếng Việt không dấu, từ tiếng Anh, brand; tách token bằng
    quy hoạch động trên từ điển âm tiết.
  - Tuổi đời, đuôi (`.vn` > `.com.vn` > đuôi phụ), từ khóa "nóng" (tài chính, BĐS, game…).
- **Loại tên viết tắt / rác** (`isAbbr`): chuỗi không ghép được thành từ, ít/không nguyên âm,
  cụm phụ âm dài → ẩn khỏi feed.
- **Phiên bản hóa điểm** (`SCORE_VERSION`) để re-score khi đổi công thức/từ điển.
- **Chấm brandability bằng AI** theo rubric mốc neo nhất quán (0–100):
  - **Batch rerank** toàn bộ `.vn` mới qua **Claude Code CLI** (dùng subscription, 0đ API),
    fallback sang **Claude API** nếu CLI lỗi.
  - Feed hiển thị điểm AI khi đã chấm (ký hiệu ✦), ngược lại dùng điểm heuristic.

## 3. Phân tích AI theo từng tên miền

- **Phân tích on-demand** (nút ✦ AI): ý nghĩa/cách đọc, brandability, ngành phù hợp,
  ước tính giá bán lại tại thị trường VN, kết luận có nên mua không (`worthBuying`).
- **Cache kết quả** (`domain_analysis`) để không gọi lại API; batch rerank ghi cache sẵn.
- **Mô hình linh hoạt:** Haiku (nhanh/rẻ) cho on-demand & parse filter; Sonnet cho batch/định giá.

## 4. Kiểm tra DNS (còn trống / đã đăng ký)

- **Check qua bản ghi NS/SOA/A** (vì `.vn` không có whois công khai) → `taken` / `available`.
- **Batch định kỳ** ưu tiên domain lâu chưa check (nulls-first), chạy theo lô có giới hạn
  concurrency; domain mới được check ngay sau khi poll.
- Trạng thái hiển thị trực tiếp trên feed và trang chi tiết.

## 5. Feed công khai & bộ lọc

- **Feed phân trang** các tên miền đang `freed`, mặc định lọc 90 ngày gần nhất.
- **Bộ lọc đa tiêu chí:** đuôi (TLD), độ dài, điểm, tuổi, trạng thái DNS, khoảng thời gian
  (hôm nay / 7d / 30d / 90d / 180d), tìm theo chuỗi con trong tên, sắp xếp (điểm/mới/tuổi).
- **Tự loại** đuôi theo tỉnh/thành và tên viết tắt.
- **Đếm "mới hôm nay"** (còn trống) + facet theo đuôi.
- **AI Smart Filter:** gõ mô tả tiếng Việt tự nhiên → AI (Haiku) chuyển thành bộ lọc có cấu trúc.

## 6. Tìm kiếm & gợi ý tên miền

- **Kiểm tra tên miền theo nhãn** (`/check`): kiểm tra một nhãn qua mọi đuôi `.vn`.
- **Gợi ý tên miền brandable bằng AI** từ một từ khóa/ý tưởng (8 gợi ý, kèm lý do ngắn).
- **WHOIS modal** cho domain đã được đăng ký lại.

## 7. Tài khoản, Watchlist & Yêu thích

- **Đăng nhập bằng OTP email** (mã 8 số qua Supabase Auth, magic link). Có dev-bypass cho local.
- **Watchlist ẩn danh** (localStorage) ở `/watchlist` không cần đăng nhập; opt-in digest
  một bước (email → mã → tự migrate list + bật alert).
- **Hai loại watchlist:** `favorite` (bấm ★ trên feed) và `ai` (lưu một bộ lọc tự nhiên).
- **Lưu bộ lọc hiện tại thành watchlist** để theo dõi domain mới khớp.
- **Trang watchlist chia sẻ được** qua slug ngẫu nhiên (chống đoán URL).

## 8. Cảnh báo & Email digest

- **Hàng đợi thông báo idempotent** (`notifications`, unique theo subscription+domain+kênh):
  poll ra domain mới → match mọi watchlist đang bật → xếp vào hàng đợi.
- **Gửi đa kênh:** Email (Resend) và Telegram bot.
- **Email digest hằng ngày:** mỗi watchlist được bật alert nhận top tên miền điểm AI ≥ 60,
  bỏ domain đã gửi trong 30 ngày, kèm phân tích AID; chống gửi trùng (`digest_sent`).
- **Template email** HTML kèm điểm, trạng thái và phân tích.

## 9. Programmatic SEO

- **Trang chi tiết từng tên miền** `/d/[name]` (ISR 1h, on-demand): facts, phân tích AI,
  tên miền liên quan (cùng ngành + điểm tương đương), CTA kiểm tra/đăng ký.
- **Meta/OG/canonical động** + 3 khối **schema.org** (Product/Offer, BreadcrumbList, FAQPage)
  cho rich results.
- **OG image động** `/d/[name]/og` (điểm + trạng thái) + nút chia sẻ (native share/copy).
- **Trang theo chiều cắt:** `/ngay/[date]` (theo ngày free), `/duoi/[tld]` (theo đuôi),
  `/nganh/[industry]` (theo ngành AI gắn).
- **Sitemap động** (~15k URL), `robots.txt`, internal link từ feed → trang chi tiết → related.
- **RSS feed** (`/rss`).

## 10. Giveaway hằng tuần

- **Owner tặng một tên miền mỗi đợt**; người dùng đăng nhập gửi ý tưởng (1 bài/người, sửa
  được tới hạn).
- **Upvote ý tưởng** (1 vote/người/bài, không vote bài của chính mình, chỉ khi đợt còn mở).
- **Owner chọn người thắng** (snapshot ý tưởng thắng) + lưu lịch sử các đợt đã qua.

## 11. Đặt mua tên miền (tích hợp nhà đăng ký) — chỉ owner

- **Tra giá + đặt đơn đăng ký** qua nhà đăng ký tích hợp (lookup giá, TLD id, phương thức
  thanh toán, tạo đơn) — `/api/buy`.
- **Giới hạn quyền:** chỉ email owner (cấu hình qua `BUY_OWNER_EMAILS`) mới được đặt mua
  (trừ tiền tài khoản chung).

## 12. Vận hành & Giám sát (Pipeline hardening)

- **Cảnh báo owner** khi tick crash hoặc batch sáng kéo về 0 dòng (dấu hiệu nguồn roll/WAF).
- **Dead-man's switch:** Vercel Cron gọi `/api/health/poller` → email nếu poll im > 26h
  (tùy chọn khóa bằng `CRON_SECRET`, và heartbeat ngoài qua healthchecks.io).
- **Lệnh thủ công:** `bun run poll | tick | dns-tick | health | build:dicts`.
- **Trang admin** `/admin` để quản trị (giveaway, v.v.).

## 13. Đo lường (Analytics)

- **Vercel Analytics** + event funnel: `search_run`, `analyze_clicked`, `watchlist_created`,
  `digest_optin`, `giveaway_entered`, `domain_shared`.

---

## Kiến trúc tổng quan

```
            tenmien.vn (WAF)
                  │  Playwright (IP dân dụng, launchd)
                  ▼
   poll → persist + chấm heuristic → queue alert
                  │                        │
            DNS check (30')          AI rerank (Claude)
                  │                        │
                  ▼                        ▼
        ┌──────────── Postgres (Supabase) ────────────┐
        │  domains · domain_events · scores ·          │
        │  domain_analysis · watchlists · favorites ·  │
        │  subscriptions · notifications · digest_sent │
        │  giveaways/entries/votes · users · poll_state│
        └──────────────────────────────────────────────┘
                  │ (đọc cùng DB)
                  ▼
   Next.js trên Vercel: feed · /d SEO · watchlist · giveaway · RSS · API
                  │
          Email (Resend) · Telegram · digest 8h sáng VN
```

### Mô hình dữ liệu (các bảng chính)

| Bảng | Vai trò |
|------|---------|
| `domains` | Trạng thái hiện tại mỗi tên miền (PK = name) + DNS status |
| `domain_events` | Lịch sử free/gone (track drop đi drop lại) |
| `scores` | Điểm heuristic + `isAbbr` + `aiBrandability` |
| `domain_analysis` | Cache phân tích AI per-domain |
| `poll_state` | High-water mark per-table cho poll incremental |
| `users` | Tài khoản (email + telegram_chat_id) |
| `watchlists` / `favorites` | Danh sách theo dõi & yêu thích |
| `subscriptions` / `notifications` | Bộ lọc alert + hàng đợi gửi idempotent |
| `digest_sent` | Chống gửi trùng trong digest |
| `giveaways` / `giveaway_entries` / `giveaway_votes` | Giveaway + dự thi + upvote |
</content>
</invoke>
