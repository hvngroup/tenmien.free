'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/** Ô số: áp khi blur / Enter (không nhảy theo từng phím). Top-level để không mất focus. */
function RangeInput({ initial, ph, onApply }: { initial: string; ph: string; onApply: (v: string) => void }) {
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  return (
    <input
      type="number"
      min={0}
      placeholder={ph}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== initial && onApply(v)}
      onKeyDown={(e) => e.key === 'Enter' && onApply(v)}
    />
  );
}

/**
 * Khu vực lọc GỘP: tìm từ khoá (real-time) + sort + cửa sổ ngày + trạng thái +
 * bộ lọc nâng cao (đuôi/độ dài/tuổi/điểm) trong 1 panel. Điều hướng client tức thì.
 */
export function FeedToolbar({ facets, basePath = '/' }: { facets: { tld: string; n: number }[]; basePath?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function nav(mut: (p: URLSearchParams) => void) {
    const p = new URLSearchParams(Array.from(sp.entries()));
    mut(p);
    p.delete('page');
    const qs = p.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath);
  }

  // tìm từ khoá real-time (debounce)
  useEffect(() => {
    const cur = sp.get('q') ?? '';
    if (q === cur) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => nav((p) => (q ? p.set('q', q) : p.delete('q'))), 300);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const since = sp.get('since') ?? '';
  const sort = sp.get('sort') ?? 'score';
  const dns = sp.get('dns') ?? '';
  const tlds = (sp.get('tld') ?? '').split(',').filter(Boolean);
  const tldSet = new Set(tlds);
  const get = (k: string) => sp.get(k) ?? '';

  const advCount = [
    tlds.length, get('kw'),
    get('minLen') || get('maxLen'),
    get('minScore') || get('maxScore'),
    get('minAge') || get('maxAge'),
  ].filter(Boolean).length;

  const set = (key: string, val: string) => nav((p) => (val ? p.set(key, val) : p.delete(key)));
  function toggleTld(t: string) {
    const s = new Set(tldSet);
    s.has(t) ? s.delete(t) : s.add(t);
    nav((p) => (s.size ? p.set('tld', [...s].join(',')) : p.delete('tld')));
  }
  const clearAdv = () =>
    nav((p) => ['tld', 'kw', 'minLen', 'maxLen', 'minScore', 'maxScore', 'minAge', 'maxAge'].forEach((k) => p.delete(k)));

  // mặc định (k='') = 3 tháng; 'all' = tất cả lịch sử
  const dateTabs = [
    { k: 'today', l: 'hôm nay' },
    { k: '7d', l: '7 ngày' },
    { k: '30d', l: '30 ngày' },
    { k: '', l: '3 tháng' },
    { k: '180d', l: '6 tháng' },
    { k: 'all', l: 'tất cả' },
  ];
  // MẶC ĐỊNH (k='') = còn trống. 'all' = xem tất cả, 'taken' = đã đăng ký.
  const statusTabs = [{ k: '', l: 'còn trống' }, { k: 'taken', l: 'đã đăng ký' }, { k: 'all', l: 'tất cả' }];
  const sorts = [{ k: 'score', l: 'Điểm cao nhất' }, { k: 'age', l: 'Tuổi cao' }, { k: 'newest', l: 'Mới nhất' }];

  return (
    <div className="filterbar">
      {/* hàng 1: tìm + sort + nút lọc */}
      <div className="fb-top">
        <div className="search">
          <span className="ico">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" /></svg>
          </span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên miền hoặc từ khoá…" />
          {q ? <button type="button" className="clearq" onClick={() => setQ('')} title="Xóa">✕</button> : null}
        </div>
        <select className="sortsel" value={sort} onChange={(e) => set('sort', e.target.value === 'score' ? '' : e.target.value)}>
          {sorts.map((s) => <option key={s.k} value={s.k}>{s.l}</option>)}
        </select>
        <button type="button" className={`fb-toggle${advCount ? ' on' : ''}`} onClick={() => setOpen(!open)}>
          <span>⚙ Bộ lọc</span>
          {advCount ? <span className="adv-badge">{advCount}</span> : null}
          <span className={`adv-chev${open ? ' open' : ''}`}>▾</span>
        </button>
      </div>

      {/* hàng 2: cửa sổ ngày + trạng thái */}
      <div className="fb-mid">
        <div className="seg">
          {dateTabs.map((t) => (
            <button key={t.l} type="button" className={since === t.k ? 'on' : ''} onClick={() => set('since', t.k)}>{t.l}</button>
          ))}
        </div>
        <div className="seg">
          {statusTabs.map((t) => (
            <button key={t.l} type="button" className={dns === t.k ? 'on' : ''} onClick={() => set('dns', t.k)}>{t.l}</button>
          ))}
        </div>
      </div>

      {/* hàng 3: bộ lọc nâng cao (mở/đóng) */}
      {open ? (
        <div className="fb-adv">
          <div className="fb-grp fb-tld">
            <label>đuôi</label>
            <div className="chiprow">
              {facets.slice(0, 16).map((fc) => (
                <button key={fc.tld} type="button" className={`chip${tldSet.has(fc.tld) ? ' on' : ''}`} onClick={() => toggleTld(fc.tld)}>
                  .{fc.tld} <span className="muted">{fc.n}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="fb-grp"><label>độ dài</label><RangeInput initial={get('minLen')} ph="min" onApply={(v) => set('minLen', v)} /><span className="muted">–</span><RangeInput initial={get('maxLen')} ph="max" onApply={(v) => set('maxLen', v)} /></div>
          <div className="fb-grp"><label>tuổi</label><RangeInput initial={get('minAge')} ph="min" onApply={(v) => set('minAge', v)} /><span className="muted">–</span><RangeInput initial={get('maxAge')} ph="max" onApply={(v) => set('maxAge', v)} /></div>
          <div className="fb-grp"><label>điểm</label><RangeInput initial={get('minScore')} ph="min" onApply={(v) => set('minScore', v)} /><span className="muted">–</span><RangeInput initial={get('maxScore')} ph="max" onApply={(v) => set('maxScore', v)} /></div>
          {advCount ? <button type="button" className="adv-clear" onClick={clearAdv}>✕ Xóa lọc</button> : null}
        </div>
      ) : null}
    </div>
  );
}
