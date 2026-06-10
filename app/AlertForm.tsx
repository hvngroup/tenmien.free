'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function DeleteAlertButton() {
  const router = useRouter();
  async function del() {
    await fetch('/api/alert', { method: 'DELETE' });
    router.refresh();
  }
  return <button className="btn" onClick={del} title="Xóa cảnh báo AI">🗑 Xóa</button>;
}

const EXAMPLES = [
  'domain ngắn về tài chính, điểm cao',
  'tên miền .vn về bất động sản, tuổi cao',
  'domain giáo dục dễ thương hiệu',
];

/** Tạo/sửa cảnh báo AI bằng mô tả tự nhiên. Mỗi user 1 cái. */
export function AlertForm({ initial = '' }: { initial?: string }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [err, setErr] = useState('');

  async function save(desc?: string) {
    const description = (desc ?? text).trim();
    if (!description) return;
    setState('saving'); setErr('');
    try {
      const r = await fetch('/api/alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      });
      if (r.status === 401) { window.location.href = '/login'; return; }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'lỗi');
      router.refresh();
    } catch (e) {
      setState('error'); setErr(e instanceof Error ? e.message : 'lỗi');
    }
  }

  return (
    <div className="aifilter">
      <form className="aifilter-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <span className="aif-spark">🔔</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Mô tả domain bạn muốn nhận cảnh báo mỗi ngày…" />
        <button className="btn primary" type="submit" disabled={state === 'saving'}>
          {state === 'saving' ? 'Đang lưu…' : 'Lưu cảnh báo'}
        </button>
      </form>
      {state === 'error' ? <div className="aif-err">{err}</div> : (
        <div className="aif-ex">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="aif-chip" onClick={() => { setText(ex); save(ex); }}>{ex}</button>
          ))}
        </div>
      )}
    </div>
  );
}
