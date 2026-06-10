'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { track } from '@vercel/analytics';

const EXAMPLES = [
  'domain ngắn về tài chính, điểm cao',
  'tên miền .vn về bất động sản, tuổi cao',
  'domain giáo dục dễ thương hiệu',
];

/** Tạo watchlist mới bằng mô tả AI. */
export function WatchlistCreate() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [err, setErr] = useState('');

  async function create(desc?: string) {
    const description = (desc ?? text).trim();
    if (!description) return;
    setState('saving'); setErr('');
    try {
      const r = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      });
      if (r.status === 401) { window.location.href = '/login'; return; }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi');
      track('watchlist_created', { from: 'manual' });
      setText('');
      router.refresh();
    } catch (e) {
      setState('error'); setErr(e instanceof Error ? e.message : 'lỗi');
    } finally {
      if (state !== 'error') setState('idle');
    }
  }

  return (
    <div className="aifilter">
      <form className="aifilter-form" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <span className="aif-spark">✦</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Mô tả watchlist — watchlist chọn 📧 sẽ gửi top domain qua email mỗi ngày" />
        <button className="btn primary" type="submit" disabled={state === 'saving'}>
          {state === 'saving' ? 'Đang tạo…' : '+ Tạo watchlist'}
        </button>
      </form>
      {state === 'error' ? <div className="aif-err">{err}</div> : (
        <div className="aif-ex">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="aif-chip" onClick={() => { setText(ex); create(ex); }}>{ex}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Nút chọn nhận email + xóa cho 1 watchlist. */
export function WatchlistControls({ id, type, alertEnabled }: { id: number; type: 'favorite' | 'ai'; alertEnabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setAlert() {
    if (alertEnabled || busy) return;
    setBusy(true);
    await fetch('/api/watchlist', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
    track('digest_optin', { type });
    router.refresh();
    setBusy(false);
  }
  async function del() {
    if (busy) return;
    setBusy(true);
    await fetch('/api/watchlist', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="wl-ctrl">
      <button className={`pill ${alertEnabled ? 'free' : 'unknown'}`} onClick={setAlert} disabled={alertEnabled || busy} title="Nhận email top 10 mỗi ngày">
        {alertEnabled ? '📧 Đang nhận email' : '📧 Chọn nhận email'}
      </button>
      {type === 'ai' ? <button className="iconbtn" onClick={del} disabled={busy} title="Xóa watchlist">🗑</button> : null}
    </div>
  );
}
