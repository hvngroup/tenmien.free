import Link from 'next/link';
import { getCurrentUser } from '../../src/lib/auth';
import { listSubscriptions } from '../../src/db/watchlist';
import type { DomainFilter } from '../../src/core/filter';
import { createWatchlistAction, deleteWatchlistAction, toggleWatchlistAction } from './actions';

export const dynamic = 'force-dynamic';

function filterSummary(f: DomainFilter): string {
  const parts: string[] = [];
  if (f.tld?.length) parts.push(`đuôi: ${f.tld.join(', ')}`);
  if (f.minLen != null || f.maxLen != null) parts.push(`độ dài: ${f.minLen ?? ''}–${f.maxLen ?? ''}`);
  if (f.minScore != null) parts.push(`điểm ≥ ${f.minScore}`);
  if (f.keywords?.length) parts.push(`từ khóa: ${f.keywords.join(', ')}`);
  return parts.length ? parts.join(' · ') : 'tất cả domain';
}

export default async function WatchlistPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="wrap">
        <header className="top">
          <h1>Watchlist</h1>
          <p>Bạn cần <Link href="/login">đăng nhập</Link> để tạo watchlist nhận alert riêng.</p>
        </header>
      </div>
    );
  }

  const subs = await listSubscriptions(user.id);

  return (
    <div className="wrap">
      <header className="top">
        <h1>Watchlist của bạn</h1>
        <p>{user.email} · nhận alert khi domain khớp tiêu chí được giải phóng. <Link href="/">← feed</Link></p>
      </header>

      <form className="filters" action={createWatchlistAction}>
        <div className="grp"><input className="q" name="label" placeholder="tên watchlist" /></div>
        <div className="grp"><label>đuôi</label><input className="q" name="tld" placeholder="vn, com.vn" /></div>
        <div className="grp">
          <label>độ dài</label>
          <input name="minLen" type="number" min={1} placeholder="min" />
          <span className="muted">–</span>
          <input name="maxLen" type="number" min={1} placeholder="max" />
        </div>
        <div className="grp"><label>điểm ≥</label><input name="minScore" type="number" min={0} max={100} placeholder="0" /></div>
        <div className="grp"><input className="q" name="keywords" placeholder="từ khóa: shop, pay" /></div>
        <div className="grp">
          <label><input type="checkbox" name="channels" value="email" defaultChecked /> email</label>
          <label><input type="checkbox" name="channels" value="telegram" /> telegram</label>
        </div>
        <button className="go" type="submit">+ Tạo</button>
      </form>

      <div className="count">{subs.length} watchlist</div>
      <table>
        <thead>
          <tr><th>tên</th><th>tiêu chí</th><th style={{ width: 110 }}>kênh</th><th style={{ width: 70 }}>bật</th><th style={{ width: 70 }}></th></tr>
        </thead>
        <tbody>
          {subs.map((s) => (
            <tr key={s.id}>
              <td className="name"><Link href={`/watchlist/${s.id}`}>{s.label}</Link></td>
              <td className="why">{filterSummary(s.filter as DomainFilter)} · <Link href={`/watchlist/${s.id}`}>sửa / xem khớp →</Link></td>
              <td className="muted">{(s.channels as string[]).join(', ')}</td>
              <td>
                <form action={toggleWatchlistAction} style={{ display: 'inline' }}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="active" value={s.active ? '0' : '1'} />
                  <button className={`chip${s.active ? ' on' : ''}`} type="submit">{s.active ? 'bật' : 'tắt'}</button>
                </form>
              </td>
              <td>
                <form action={deleteWatchlistAction} style={{ display: 'inline' }}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="chip" type="submit">xóa</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
