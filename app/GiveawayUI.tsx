'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { track } from '@vercel/analytics';

/** Nút upvote 1 ý tưởng. Chỉ đăng nhập mới vote; chủ bài không tự vote. Optimistic. */
export function VoteButton({
  entryId,
  initialVotes,
  initialVoted,
  loggedIn,
  isOwn,
  open,
}: {
  entryId: number;
  initialVotes: number;
  initialVoted: boolean;
  loggedIn: boolean;
  isOwn: boolean;
  open: boolean;
}) {
  const [votes, setVotes] = useState(initialVotes);
  const [voted, setVoted] = useState(initialVoted);
  const [busy, setBusy] = useState(false);

  async function vote() {
    if (busy) return;
    if (!loggedIn) { window.location.href = '/login'; return; }
    if (isOwn || !open) return;
    // optimistic
    const nextVoted = !voted;
    setVoted(nextVoted);
    setVotes((v) => v + (nextVoted ? 1 : -1));
    setBusy(true);
    try {
      const r = await fetch('/api/giveaway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'vote', entryId }),
      });
      if (r.status === 401) { window.location.href = '/login'; return; }
      const j = await r.json();
      if (j?.ok) { setVoted(j.voted); setVotes(j.votes); track('idea_voted', { voted: j.voted }); }
      else { setVoted(voted); setVotes(votes); } // rollback
    } catch {
      setVoted(voted); setVotes(votes);
    } finally {
      setBusy(false);
    }
  }

  const title = isOwn ? 'Không thể vote bài của mình' : !open ? 'Giveaway đã đóng' : loggedIn ? (voted ? 'Bỏ vote' : 'Upvote ý tưởng này') : 'Đăng nhập để vote';
  return (
    <button
      type="button"
      className={`gv-vote${voted ? ' on' : ''}`}
      onClick={vote}
      disabled={busy || isOwn || (!open && loggedIn)}
      title={title}
    >
      <span className="gv-vote-arrow">▲</span>
      <span className="gv-vote-n">{votes}</span>
    </button>
  );
}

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
    return (
      <div style={{ textAlign: 'center' }}>
        <a className="btn primary" href="/login">Đăng nhập để tham gia</a>
      </div>
    );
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
      {initialIdea ? <div className="gv-hint">✓ Bạn đã dự thi — sửa lại bên dưới rồi bấm cập nhật bất cứ lúc nào tới hết hạn.</div> : null}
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

function isoToLocal(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Owner: sửa / huỷ giveaway đang chạy. */
export function OwnerEdit({
  id,
  domainName,
  title,
  endsAtISO,
}: {
  id: number;
  domainName: string;
  title: string | null;
  endsAtISO: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [domain, setDomain] = useState(domainName);
  const [ttl, setTtl] = useState(title ?? '');
  const [endsAt, setEndsAt] = useState(() => isoToLocal(endsAtISO));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/giveaway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update', giveawayId: id, domainName: domain.trim(), title: ttl.trim(), endsAt: new Date(endsAt).toISOString() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Lỗi lưu');
      setOpen(false);
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (busy || !confirm('Huỷ giveaway này? Tất cả bài dự thi sẽ bị xoá.')) return;
    setBusy(true);
    await fetch('/api/giveaway', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', giveawayId: id }),
    });
    router.refresh();
    setBusy(false);
  }

  if (!open) {
    return <button className="gv-editlink" onClick={() => setOpen(true)}>⚙ Owner — sửa giveaway</button>;
  }
  return (
    <form className="gv-owner" onSubmit={save}>
      <div className="gv-owner-h">⚙ Sửa giveaway tuần này</div>
      <input className="gv-in" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="Tên miền" required />
      <input className="gv-in" value={ttl} onChange={(e) => setTtl(e.target.value)} placeholder="Tiêu đề (tuỳ chọn)" />
      <label className="gv-lbl">Hết hạn nộp bài
        <input className="gv-in" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required />
      </label>
      <div className="gv-foot">
        <button className="btn primary" type="submit" disabled={busy || !domain.trim()}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
        <button type="button" className="gv-editlink" onClick={() => setOpen(false)}>Đóng</button>
        <button type="button" className="pill taken" onClick={remove} disabled={busy}>🗑 Huỷ giveaway</button>
      </div>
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
