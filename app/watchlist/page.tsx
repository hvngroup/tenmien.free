import Link from 'next/link';
import { getCurrentUser } from '../../src/lib/auth';
import { listSubscriptions } from '../../src/db/watchlist';
import type { DomainFilter } from '../../src/core/filter';
import { createWatchlistAction, deleteWatchlistAction, toggleWatchlistAction } from './actions';

export const dynamic = 'force-dynamic';

function filterSummary(f: DomainFilter): string {
  const parts: string[] = [];
  if (f.tld?.length) parts.push(`đuôi ${f.tld.join(', ')}`);
  if (f.minLen != null || f.maxLen != null) parts.push(`độ dài ${f.minLen ?? ''}–${f.maxLen ?? ''}`);
  if (f.minScore != null) parts.push(`điểm ≥ ${f.minScore}`);
  if (f.keywords?.length) parts.push(`từ khóa "${f.keywords.join(', ')}"`);
  return parts.length ? parts.join(' · ') : 'tất cả tên miền';
}

function Header() {
  return (
    <div className="head">
      <div>
        <div className="brand">tenmienfree<span className="dot">.vn</span></div>
        <div className="sub">Watchlist — nhận alert khi tên miền khớp tiêu chí được giải phóng.</div>
      </div>
      <div className="headcta">
        <a className="btn" href="/">← Feed</a>
        <a className="btn" href="/check">⌕ Kiểm tra</a>
      </div>
    </div>
  );
}

export default async function WatchlistPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="wrap">
        <Header />
        <h1 style={{ fontSize: 22 }}>Watchlist</h1>
        <p className="muted">Bạn cần <Link href="/login">đăng nhập</Link> để tạo watchlist nhận alert riêng.</p>
      </div>
    );
  }
  const subs = await listSubscriptions(user.id);

  return (
    <div className="wrap">
      <Header />
      <div className="hero">
        <div className="big">{subs.length} <small>watchlist</small></div>
      </div>
      <p className="muted" style={{ marginTop: -8, marginBottom: 16 }}>{user.email}</p>

      <details className="adv" open={subs.length === 0}>
        <summary>+ Tạo watchlist mới</summary>
        <form className="wl-form" action={createWatchlistAction}>
          <input name="label" placeholder="Tên watchlist (vd: Bank .vn ngắn)" className="wl-label" />
          <div className="wl-grid">
            <label>đuôi<input name="tld" placeholder="vn, com.vn" /></label>
            <label>từ khóa<input name="keywords" placeholder="bank, pay" /></label>
            <label>độ dài min<input name="minLen" type="number" min={1} /></label>
            <label>độ dài max<input name="maxLen" type="number" min={1} /></label>
            <label>điểm ≥<input name="minScore" type="number" min={0} max={100} /></label>
          </div>
          <div className="wl-channels">
            <label><input type="checkbox" name="channels" value="email" defaultChecked /> email</label>
            <label><input type="checkbox" name="channels" value="telegram" /> telegram</label>
            <button className="btn primary" type="submit">+ Tạo watchlist</button>
          </div>
        </form>
      </details>

      <div className="list" style={{ marginTop: 8 }}>
        {subs.map((s) => (
          <div className="wl-card" key={s.id}>
            <div className="wl-main">
              <Link href={`/watchlist/${s.id}`} className="wl-name">{s.label}</Link>
              <div className="muted wl-crit">{filterSummary(s.filter as DomainFilter)}</div>
            </div>
            <div className="wl-actions">
              <span className="muted wl-ch">{(s.channels as string[]).join(' · ')}</span>
              <form action={toggleWatchlistAction}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="active" value={s.active ? '0' : '1'} />
                <button className={`pill ${s.active ? 'free' : 'unknown'}`} type="submit">{s.active ? '● đang bật' : '○ tắt'}</button>
              </form>
              <Link className="iconbtn" href={`/watchlist/${s.id}`} title="Sửa / xem khớp">✎</Link>
              <form action={deleteWatchlistAction}>
                <input type="hidden" name="id" value={s.id} />
                <button className="iconbtn" type="submit" title="Xóa">🗑</button>
              </form>
            </div>
          </div>
        ))}
        {subs.length === 0 ? <div className="muted" style={{ padding: 24, textAlign: 'center' }}>Chưa có watchlist nào. Tạo một cái ở trên ☝</div> : null}
      </div>
    </div>
  );
}
