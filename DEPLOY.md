# VNDrop — Đưa lên production

Code đã xong (local docker chạy đủ). Các bước còn lại là **cấu hình + secrets**.

## 1. Database → Supabase  ✅ ĐÃ PUSH + SEED + RLS
Project: `kulinifidcguqvdjtvwh` (region aws-1-us-east-2). 7 bảng đã tạo, RLS bật, seed 336 domain.
Client đã set `prepare:false` (an toàn transaction pooler).

Connection string (thay PASSWORD = mật khẩu DB của bạn):
```bash
# Vercel (serverless, IPv4) → TRANSACTION POOLER, port 6543
DATABASE_URL='postgresql://postgres.kulinifidcguqvdjtvwh:PASSWORD@aws-1-us-east-2.pooler.supabase.com:6543/postgres'
# Mac poller (launchd) → SESSION POOLER, port 5432
DATABASE_URL='postgresql://postgres.kulinifidcguqvdjtvwh:PASSWORD@aws-1-us-east-2.pooler.supabase.com:5432/postgres'
```
(Direct `db.xxx.supabase.co:5432` là IPv6-only — KHÔNG dùng cho Vercel.)
Push lại khi schema đổi: `DATABASE_URL=<session-pooler> bun run db:push`

## 2. Supabase Auth (magic link)
Lấy ở Supabase → Project Settings → API. Thêm vào `.env` (và Vercel env):
```
NEXT_PUBLIC_SUPABASE_URL=https://kulinifidcguqvdjtvwh.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon/publishable key>
```
Supabase → Authentication → URL Configuration: thêm `https://<domain>/auth/callback` vào Redirect URLs.
Bỏ `DEV_USER_ID` ở prod (có Supabase env là auth thật bật).

## 3. Feed → Vercel
Deploy repo lên Vercel. Set env: `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
(Feed + watchlist + RSS chạy trên Vercel; poller KHÔNG chạy ở đây — xem bước 5.)

## 4. Kênh thông báo
- **Telegram:** tạo bot qua @BotFather → `TELEGRAM_BOT_TOKEN`.
  ⚠️ CÒN THIẾU: luồng để user **link tài khoản Telegram** (set `users.telegram_chat_id`).
  Cần làm: user nhắn bot lệnh `/start <code>` → lưu chat_id. Hiện tại chỉ email gửi được
  (đã có `users.email` từ auth).
- **Email:** tạo tài khoản Resend → verify domain → `RESEND_API_KEY`, `EMAIL_FROM`.

## 5. Hai job trên Mac (launchd)
Poll list PHẢI chạy trên IP dân dụng (tenmien.vn WAF chặn datacenter — đã verify).
DNS check chỉ cần internet (chạy đâu cũng được, để chung Mac cho gọn).

**Job A — poll list freed: MỖI NGÀY 00:00 giờ VN** (VNNIC batch theo ngày):
```bash
# sửa scripts/com.vndrop.poller.plist: /ABS/PATH, BUN_PATH (which bun), env (DATABASE_URL session pooler)
# ⚠️ StartCalendarInterval Hour=0 = nửa đêm GIỜ LOCAL Mac. Mac để GMT+7 → đúng 00:00 VN.
#    Mac để UTC → đổi Hour=17.
cp scripts/com.vndrop.poller.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.vndrop.poller.plist
launchctl start com.vndrop.poller     # chạy thử ngay (1 lần)
```

**Job B — DNS check (đã đăng ký chưa): MỖI 30 PHÚT**:
```bash
# sửa scripts/com.vndrop.dnscheck.plist: /ABS/PATH, BUN_PATH, DATABASE_URL
cp scripts/com.vndrop.dnscheck.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.vndrop.dnscheck.plist
```
- `HEARTBEAT_URL` (healthchecks.io): dead-man's-switch báo khi poller chết.
- `bun run health` kiểm tra thủ công poll cuối có quá cũ không.
- `bun run tick` (poll thủ công) · `bun run dns-tick` (DNS check thủ công).

## 6. Phase 0 gating (TRƯỚC khi chạy public thật)
- **Đo cadence VNNIC:** xem nguồn cập nhật bao lâu/lần → chỉnh `StartInterval` trong plist
  (đang 1800s/30 phút; nguồn ~520 domain/ngày nên đừng để 5 phút — dễ bị block).
- **ToS:** đọc điều khoản tenmien.vn/VNNIC về tái sử dụng + tái phát dữ liệu (go/no-go).

## Lệnh hữu ích
```bash
bun run poll        # poll thủ công, in top theo điểm
bun run tick        # 1 vòng: poll + match + gửi alert (launchd dùng cái này)
bun run dev         # feed + watchlist local (localhost:3000)
bun run test        # 30 tests
bun run build:dicts # build lại từ điển scoring
```
