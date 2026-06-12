'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { track } from '@vercel/analytics';
import { addAnonList } from './anon-watchlist';

/**
 * Nút "Theo dõi kết quả lọc này" → tạo watchlist từ filter hiện tại → mở link watchlist.
 * Chưa đăng nhập: KHÔNG đẩy sang /login (friction giết retention loop — TODOS P2);
 * lưu localStorage rồi đưa tới /watchlist, xác minh email chỉ khi muốn nhận digest.
 */
export function FollowFilterButton({ filter, label, loggedIn }: { filter: unknown; label: string; loggedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function follow() {
    if (busy) return;
    if (!loggedIn) {
      addAnonList(label, filter);
      track('watchlist_created', { from: 'anon' });
      router.push('/watchlist');
      return;
    }
    setBusy(true);
    try {
      const r = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filter, label }),
      });
      if (r.status === 401) { window.location.href = '/login'; return; }
      const j = await r.json();
      if (j?.slug) { track('watchlist_created', { from: 'follow_filter' }); router.push(`/watchlist/${j.slug}`); }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="btn primary" onClick={follow} disabled={busy} style={{ whiteSpace: 'nowrap' }}>
      {busy ? 'Đang tạo…' : '📋 Theo dõi kết quả này'}
    </button>
  );
}
