'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { track } from '@vercel/analytics';

/** Form gửi/sửa ý tưởng dự thi. */
export function EntryForm({
  giveawayId,
  initialIdea,
  loggedIn,
  open,
}: {
  giveawayId: number;
  initialIdea: string | null;
  loggedIn: boolean;
  open: boolean;
}) {
  const [idea, setIdea] = useState(initialIdea ?? '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  if (!loggedIn) {
    return <a className="btn primary" href="/login">Đăng nhập để tham gia</a>;
  }
  if (!open) {
    return <div className="muted">Đã hết hạn nộp bài tuần này — chờ owner công bố người thắng.</div>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('saving');
    setMsg('');
    try {
      const r = await fetch('/api/giveaway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'enter', giveawayId, idea: idea.trim() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Lỗi gửi bài');
      track('giveaway_entered');
      setState('saved');
    } catch (err) {
      setState('error');
      setMsg(err instanceof Error ? err.message : 'Lỗi');
    }
  }

  return (
    <form className="gv-form" onSubmit={submit}>
      <textarea
        className="gv-idea"
        value={idea}
        onChange={(e) => setIdea(e.target.value)}
        placeholder="Ý tưởng xây website với tên miền này… (càng cụ thể càng dễ thắng)"
        rows={5}
        maxLength={2000}
        required
      />
      <div className="gv-foot">
        <button className="btn primary" type="submit" disabled={state === 'saving' || idea.trim().length < 10}>
          {state === 'saving' ? 'Đang gửi…' : initialIdea ? 'Cập nhật bài dự thi' : 'Gửi bài dự thi'}
        </button>
        {state === 'saved' ? <span className="gv-ok">✓ Đã ghi nhận! Sửa lại bất cứ lúc nào tới hết hạn.</span> : null}
        {state === 'error' ? <span className="gv-err">{msg}</span> : null}
      </div>
    </form>
  );
}

function localDefault(): string {
  // mặc định: 7 ngày tới, 23:59 — định dạng cho input datetime-local
  const d = new Date(Date.now() + 7 * 86_400_000);
  d.setHours(23, 59, 0, 0);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Owner: tạo giveaway tuần mới. */
export function OwnerCreate() {
  const router = useRouter();
  const [domain, setDomain] = useState('');
  const [title, setTitle] = useState('');
  const [endsAt, setEndsAt] = useState(localDefault);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/giveaway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          domainName: domain.trim(),
          title: title.trim() || undefined,
          endsAt: new Date(endsAt).toISOString(),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Lỗi tạo');
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="gv-owner" onSubmit={create}>
      <div className="gv-owner-h">⚙ Owner — tạo giveaway tuần mới</div>
      <input className="gv-in" placeholder="Tên miền giải (vd: shipdanang.vn)" value={domain} onChange={(e) => setDomain(e.target.value)} required />
      <input className="gv-in" placeholder="Tiêu đề (tuỳ chọn)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <label className="gv-lbl">Hết hạn nộp bài
        <input className="gv-in" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required />
      </label>
      <button className="btn primary" type="submit" disabled={busy || !domain.trim()}>{busy ? 'Đang tạo…' : '+ Mở giveaway'}</button>
      {msg ? <span className="gv-err">{msg}</span> : null}
    </form>
  );
}

/** Owner: chọn 1 bài làm người thắng. */
export function PickWinnerButton({ giveawayId, userId }: { giveawayId: number; userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function pick() {
    if (busy || !confirm('Chọn người này thắng giveaway?')) return;
    setBusy(true);
    await fetch('/api/giveaway', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'winner', giveawayId, userId }),
    });
    router.refresh();
    setBusy(false);
  }

  return <button className="pill free" onClick={pick} disabled={busy} title="Chọn người thắng">🏆 Chọn thắng</button>;
}
