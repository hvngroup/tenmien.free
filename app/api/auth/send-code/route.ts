import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../src/lib/supabase/admin';
import { sendEmail } from '../../../../src/alerts/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function codeEmailHtml(code: string): string {
  return `<div style="max-width:420px;margin:0 auto;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#fff5e1;padding:28px;border-radius:16px">
    <div style="font-size:24px;font-weight:900;margin-bottom:4px"><span style="color:#e4002b">tênmiền</span><span style="color:#f5a300">.free</span></div>
    <p style="color:#3a2614;font-size:14px;margin:14px 0 8px">Mã đăng nhập của bạn:</p>
    <div style="font-size:34px;font-weight:900;letter-spacing:10px;color:#e4002b;text-align:center;background:#fff;border:2px solid #f1dbb0;border-radius:12px;padding:16px 8px">${code}</div>
    <p style="color:#a07a4c;font-size:12px;margin-top:14px">Mã hết hạn sau 1 giờ. Nếu bạn không yêu cầu đăng nhập, bỏ qua email này.</p>
  </div>`;
}

/**
 * Sinh mã OTP 6 số qua Supabase admin (generateLink) rồi gửi bằng Resend của mình.
 * Không dùng SMTP/email-template của Supabase → không bị Gmail prefetch đốt token, gửi từ
 * domain đã verify (noreply@tenmien.free) tới mọi user. Client verify bằng verifyOtp(type:'email').
 */
export async function POST(request: Request) {
  let email = '';
  try {
    const body = await request.json();
    email = String(body?.email ?? '').trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: 'Yêu cầu không hợp lệ' }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Email không hợp lệ' }, { status: 400 });
  }

  try {
    const admin = getSupabaseAdmin();
    // generateLink type 'magiclink' chỉ cho user đã tồn tại → nếu chưa có thì tạo (auto-signup).
    let res = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (res.error && /not\s*found|no\s*user|does not exist|user.*exist/i.test(res.error.message)) {
      await admin.auth.admin.createUser({ email, email_confirm: true });
      res = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    }
    if (res.error) throw res.error;
    const code = res.data.properties?.email_otp;
    if (!code) throw new Error('Không sinh được mã');

    const ok = await sendEmail(email, `${code} là mã đăng nhập tênmiền.free`, codeEmailHtml(code));
    if (!ok) throw new Error('Gửi email thất bại');
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi gửi mã';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
