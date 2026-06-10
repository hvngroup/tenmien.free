'use client';
import { useState } from 'react';
import { getSupabaseBrowser } from '../../src/lib/supabase/client';

const configured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [msg, setMsg] = useState('');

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
      <header className="top">
        <h1>Đăng nhập tenmienfree.vn</h1>
        <p>Nhập email, nhận link đăng nhập (magic link). Không cần mật khẩu.</p>
      </header>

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
