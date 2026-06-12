'use client';

import { useEffect, useState } from 'react';
import { track } from '@vercel/analytics';
import { getSupabaseBrowser } from '../../src/lib/supabase/client';
import { getAnonLists, removeAnonList, clearAnonLists, type AnonList } from '../anon-watchlist';

/**
 * /watchlist cho khách CHƯA đăng nhập (TODOS P2 — bỏ friction login):
 *
 *   theo dõi bộ lọc ──▶ localStorage ──▶ xem ở đây (không cần tài khoản)
 *                                          │  "nhận email hằng ngày"
 *                                          ▼
 *               nhập email → mã 8 số (OTP có sẵn, kiêm double-opt-in chống spam)
 *                                          │
 *                                          ▼
 *        verifyOtp tạo session → POST từng list lên server (list đầu bật digest)
 *                              → xóa localStorage → reload (thành user đầy đủ)
 */
export function AnonWatchlists() {
  const [lists, setLists] = useState<AnonList[]>([]);
  const [step, setStep] = useState<'idle' | 'email' | 'code' | 'migrating'>('idle');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setLists(getAnonLists());
  }, []);

  function remove(id: string) {
    removeAnonList(id);
    setLists(getAnonLists());
  }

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

  async function verifyAndMigrate(e: React.FormEvent) {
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
      setStep('migrating');
      // chuyển từng list local lên tài khoản; list ĐẦU bật digest luôn (lý do user nhập email)
      const all = getAnonLists();
      for (let i = 0; i < all.length; i++) {
        await fetch('/api/watchlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filter: all[i]!.filter, label: all[i]!.label, alert: i === 0 }),
        });
      }
      track('digest_optin', { type: 'anon_convert' });
      clearAnonLists();
      window.location.reload(); // server đọc session cookie → view user đầy đủ
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Mã không đúng hoặc đã hết hạn');
      setStep('code');
      setBusy(false);
    }
  }

  if (lists.length === 0) {
    return (
      <div className="anonwl-empty">
        <p>
          Chưa có watchlist nào. Ra <a href="/">danh sách</a>, lọc theo ý bạn rồi bấm{' '}
          <b>“📋 Theo dõi kết quả này”</b> — không cần đăng nhập.
        </p>
        <p className="muted">
          Đã có tài khoản? <a href="/login">Đăng nhập</a>
        </p>
      </div>
    );
  }

  return (
    <div className="anonwl">
      <div className="anonwl-note">
        ✓ Watchlist đang lưu <b>trên trình duyệt này</b>. Muốn nhận <b>email top domain mỗi ngày</b>{' '}
        (và giữ list khi đổi máy) thì xác minh email — 1 bước, không cần mật khẩu.
      </div>

      {lists.map((l) => (
        <div className="wl-card" key={l.id}>
          <div className="wl-head">
            <b>✦ {l.label}</b>
            <button className="iconbtn" title="Xóa" onClick={() => remove(l.id)}>
              🗑
            </button>
          </div>
        </div>
      ))}

      {step === 'idle' ? (
        <button className="btn primary" onClick={() => setStep('email')}>
          📧 Nhận email hằng ngày cho list này
        </button>
      ) : null}

      {step === 'email' ? (
        <form className="anonwl-form" onSubmit={sendCode}>
          <input
            className="auth-input"
            type="email"
            required
            placeholder="email@cua-ban.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="btn primary" disabled={busy}>
            {busy ? 'Đang gửi mã…' : 'Gửi mã xác minh'}
          </button>
        </form>
      ) : null}

      {step === 'code' ? (
        <form className="anonwl-form" onSubmit={verifyAndMigrate}>
          <input
            className="auth-input auth-code"
            inputMode="numeric"
            required
            maxLength={8}
            placeholder="········"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="btn primary" disabled={busy}>
            {busy ? 'Đang kiểm tra…' : 'Xác minh & bật email'}
          </button>
        </form>
      ) : null}

      {step === 'migrating' ? <p className="muted">Đang chuyển watchlist vào tài khoản…</p> : null}
      {msg ? <p className="auth-err">{msg}</p> : null}
    </div>
  );
}
