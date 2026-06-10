'use client';
import { useState } from 'react';

/** Nút ★ trên feed: chưa đăng nhập → link login; đã đăng nhập → bật/tắt yêu thích. */
export function FavButton({ domain, initial, loggedIn }: { domain: string; initial: boolean; loggedIn: boolean }) {
  const [fav, setFav] = useState(initial);
  const [busy, setBusy] = useState(false);

  if (!loggedIn) {
    return (
      <a className="iconbtn" href="/login" title="Đăng nhập để lưu yêu thích">☆</a>
    );
  }

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch('/api/favorite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain }),
      });
      if (r.status === 401) {
        window.location.href = '/login';
        return;
      }
      const j = await r.json();
      setFav(!!j.favorited);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className={`iconbtn${fav ? ' on' : ''}`} onClick={toggle} title={fav ? 'Bỏ yêu thích' : 'Lưu vào yêu thích'} disabled={busy}>
      {fav ? '★' : '☆'}
    </button>
  );
}
