'use client';
import { useState } from 'react';
import { getSupabaseBrowser } from '../../src/lib/supabase/client';
import { TopNav } from '../TopNav';

const configured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const authErr =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('error') === 'auth';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    try {
      const sb = getSupabaseBrowser();
      const { error } = await sb.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      setState('sent');
    } catch (err) {
      setState('error');
      setMsg(err instanceof Error ? err.message : 'Lỗi gửi magic link');
    }
  }

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiền<span className="dot">.free</span></div>
          <div className="sub">Đăng nhập bằng email — nhận magic link, không cần mật khẩu.</div>
        </div>
        <TopNav user={null} />
      </div>
      <h1 style={{ fontSize: 22, margin: '8px 0 14px' }}>Đăng nhập</h1>

      {authErr ? (
        <p className="muted" style={{ color: 'var(--red)' }}>
          Link đăng nhập không hợp lệ hoặc đã hết hạn. Gửi lại magic link bên dưới.
        </p>
      ) : null}

      {!configured ? (
        <p className="muted">
          Supabase Auth chưa cấu hình (thiếu NEXT_PUBLIC_SUPABASE_URL / ANON_KEY). Ở dev,
          watchlist dùng user giả qua DEV_USER_ID — vào thẳng <a href="/watchlist">/watchlist</a>.
        </p>
      ) : state === 'sent' ? (
        <p className="muted">Đã gửi magic link tới <b>{email}</b>. Kiểm tra hộp thư.</p>
      ) : (
        <form className="filters" onSubmit={submit}>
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
          <button className="go" type="submit" disabled={state === 'sending'}>
            {state === 'sending' ? 'Đang gửi…' : 'Gửi magic link'}
          </button>
          {state === 'error' ? <span className="muted">{msg}</span> : null}
        </form>
      )}
    </div>
  );
}
