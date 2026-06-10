'use client';
import { useState } from 'react';
import { getSupabaseBrowser } from '../../src/lib/supabase/client';
import { TopNav } from '../TopNav';

const configured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Đăng nhập bằng MÃ OTP 6 số. Mã sinh server-side (admin.generateLink) + gửi qua Resend của
 * mình (noreply@tenmien.free) — KHÔNG phụ thuộc SMTP/email-template Supabase. Mã 6 số không có
 * link nên không bị Gmail prefetch đốt token. Verify bằng verifyOtp(type:'email').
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
      // reload đầy đủ để server component đọc được cookie session vừa set
      window.location.assign('/watchlist');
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
          <div className="sub">Đăng nhập bằng email — nhận mã 6 số, không cần mật khẩu.</div>
        </div>
        <TopNav user={null} />
      </div>
      <h1 style={{ fontSize: 22, margin: '8px 0 14px' }}>Đăng nhập</h1>

      {!configured ? (
        <p className="muted">
          Supabase Auth chưa cấu hình (thiếu NEXT_PUBLIC_SUPABASE_URL / ANON_KEY). Ở dev,
          watchlist dùng user giả qua DEV_USER_ID — vào thẳng <a href="/watchlist">/watchlist</a>.
        </p>
      ) : step === 'email' ? (
        <form className="filters" onSubmit={sendCode}>
          <div className="grp">
            <input
              className="q"
              style={{ width: 220 }}
              type="email"
              required
              placeholder="email của bạn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button className="go" type="submit" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi mã đăng nhập'}
          </button>
          {msg ? <span className="muted" style={{ color: 'var(--red)' }}>{msg}</span> : null}
        </form>
      ) : (
        <form className="filters" onSubmit={verify}>
          <p className="muted" style={{ width: '100%', margin: '0 0 6px' }}>
            Đã gửi mã tới <b>{email}</b>. Nhập mã trong email để đăng nhập.
          </p>
          <div className="grp">
            <input
              className="q"
              style={{ width: 190, letterSpacing: 6, fontSize: 18, textAlign: 'center' }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              required
              placeholder="mã 6–8 số"
              value={code}
              autoFocus
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <button className="go" type="submit" disabled={busy || code.length < 6}>
            {busy ? 'Đang kiểm tra…' : 'Đăng nhập'}
          </button>
          <button
            type="button"
            className="pill unknown"
            onClick={() => { setStep('email'); setCode(''); setMsg(''); }}
          >
            ← đổi email
          </button>
          {msg ? <span className="muted" style={{ color: 'var(--red)', width: '100%' }}>{msg}</span> : null}
        </form>
      )}
    </div>
  );
}
