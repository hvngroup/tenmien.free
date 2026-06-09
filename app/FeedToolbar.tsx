'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';

/** Toolbar tương tác: search REAL-TIME (debounce) + cửa sổ ngày + sort. Tự điều hướng URL. */
export function FeedToolbar() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function nav(mut: (p: URLSearchParams) => void) {
    const p = new URLSearchParams(Array.from(sp.entries()));
    mut(p);
    p.delete('page');
    const qs = p.toString();
    router.replace(qs ? `/?${qs}` : '/');
  }

  // real-time search: debounce 300ms, chỉ điều hướng khi khác URL hiện tại
  useEffect(() => {
    const cur = sp.get('q') ?? '';
    if (q === cur) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      nav((p) => (q ? p.set('q', q) : p.delete('q')));
    }, 300);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const since = sp.get('since') ?? '';
  const sort = sp.get('sort') ?? 'score';
  const dateTabs = [
    { key: 'today', label: 'hôm nay' },
    { key: '7d', label: '7 ngày' },
    { key: '', label: '30 ngày' },
  ];

  return (
    <div className="toolbar">
      <div className="search">
        <span className="ico">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" />
          </svg>
        </span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên miền hoặc từ khóa…" />
        {q ? <button type="button" className="clearq" onClick={() => setQ('')} title="Xóa">✕</button> : null}
      </div>
      <div className="seg">
        {dateTabs.map((t) => (
          <button
            key={t.label}
            type="button"
            className={since === t.key ? 'on' : ''}
            onClick={() => nav((p) => (t.key ? p.set('since', t.key) : p.delete('since')))}
          >
            {t.label}
          </button>
        ))}
      </div>
      <select
        className="sortsel"
        value={sort}
        onChange={(e) => nav((p) => (e.target.value === 'score' ? p.delete('sort') : p.set('sort', e.target.value)))}
      >
        <option value="score">Điểm cao nhất</option>
        <option value="age">Tuổi cao</option>
        <option value="newest">Mới nhất</option>
      </select>
    </div>
  );
}
