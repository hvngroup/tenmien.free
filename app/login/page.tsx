'use client';
import { useState } from 'react';
import { getSupabaseBrowser } from '../../src/lib/supabase/client';
import { TopNav } from '../TopNav';

const configured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Đăng nhập bằng MÃ OTP. Mã sinh server-side (admin.generateLink) + gửi qua Resend của mình
 * (noreply@tenmien.free) — KHÔNG phụ thuộc SMTP/email-template Supabase. Mã không có link nên
 * không bị Gmail prefetch đốt token. Project này phát mã 8 số. Verify bằng verifyOtp(type:'email').
 */
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Lỗi gửi mã');
      }
      setStep('code');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Lỗi gửi mã');
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const { error } = await getSupabaseBrowser().auth.verifyOtp({
        email,
        token: code.trim(),
        type: 'email',
      });
      if (error) throw error;
      window.location.assign('/watchlist'); // reload đầy đủ để server đọc cookie session
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Mã không đúng hoặc đã hết hạn');
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiền<span className="dot">.free</span></div>
          <div className="sub">Đăng nhập bằng email — nhận mã 8 số, không cần mật khẩu.</div>
        </div>
        <TopNav user={null} />
      </div>

      <div className="authwrap">
        <div className="auth-card">
          <div className="auth-brand">tênmiền<span className="dot">.free</span></div>

          {!configured ? (
            <p className="muted" style={{ textAlign: 'center' }}>
              Supabase Auth chưa cấu hình. Ở dev vào thẳng <a href="/watchlist">/watchlist</a>.
            </p>
          ) : step === 'email' ? (
            <form className="auth-form" onSubmit={sendCode}>
              <h1 className="auth-h">Đăng nhập</h1>
              <p className="auth-sub">Nhập email, mình gửi <b>mã 8 số</b>. Không cần mật khẩu.</p>
              <input
                className="auth-input"
                type="email"
                required
                autoFocus
                placeholder="email@cua-ban.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button className="auth-btn" type="submit" disabled={busy}>
                {busy ? 'Đang gửi…' : 'Gửi mã đăng nhập'}
              </button>
              {msg ? <div className="auth-err">{msg}</div> : null}
            </form>
          ) : (
            <form className="auth-form" onSubmit={verify}>
              <h1 className="auth-h">Nhập mã 8 số</h1>
              <p className="auth-sub">Đã gửi tới <b>{email}</b>. Kiểm tra hộp thư (cả mục spam).</p>
              <input
                className="auth-input auth-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                required
                autoFocus
                placeholder="••••••••"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <button className="auth-btn" type="submit" disabled={busy || code.length < 6}>
                {busy ? 'Đang kiểm tra…' : 'Đăng nhập'}
              </button>
              <button
                type="button"
                className="auth-link"
                onClick={() => { setStep('email'); setCode(''); setMsg(''); }}
              >
                ← Đổi email
              </button>
              {msg ? <div className="auth-err">{msg}</div> : null}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
