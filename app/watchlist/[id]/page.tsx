import Link from 'next/link';
import { getCurrentUser } from '../../../src/lib/auth';
import { getSubscription } from '../../../src/db/watchlist';
import { listDomains } from '../../../src/db/queries';
import { matchesFilter, type DomainFilter } from '../../../src/core/filter';
import { updateWatchlistAction } from '../actions';
import { CheckButton } from '../../CheckButton';

export const dynamic = 'force-dynamic';

export default async function WatchlistDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="wrap">
        <header className="top"><h1>Watchlist</h1><p>Cần <Link href="/login">đăng nhập</Link>.</p></header>
      </div>
    );
  }

  const sub = await getSubscription(user.id, Number(id));
  if (!sub) {
    return (
      <div className="wrap">
        <header className="top">
          <h1>Không tìm thấy</h1>
          <p>Watchlist này không tồn tại hoặc không thuộc về bạn. <Link href="/watchlist">← watchlist</Link></p>
        </header>
      </div>
    );
  }

  const f = sub.filter as DomainFilter;
  const ch = sub.channels as string[];

  // Domain đang khớp: query SQL theo tld/len/score, rồi lọc keywords in-memory cho chính xác.
  const candidates = await listDomains({
    tld: f.tld,
    minLen: f.minLen,
    maxLen: f.maxLen,
    minScore: f.minScore,
    sort: 'score',
    limit: 200,
  });
  const matching = f.keywords?.length
    ? candidates.filter((c) =>
        matchesFilter({ name: c.name, tldType: c.tldType, length: c.length, score: c.score }, f),
      )
    : candidates;

  return (
    <div className="wrap">
      <header className="top">
        <h1>Sửa watchlist</h1>
        <p><Link href="/watchlist">← watchlist của bạn</Link></p>
      </header>

      <form className="filters" action={updateWatchlistAction}>
        <input type="hidden" name="id" value={sub.id} />
        <div className="grp"><input className="q" name="label" defaultValue={sub.label} placeholder="tên watchlist" /></div>
        <div className="grp"><label>đuôi</label><input className="q" name="tld" defaultValue={f.tld?.join(', ') ?? ''} placeholder="vn, com.vn" /></div>
        <div className="grp">
          <label>độ dài</label>
          <input name="minLen" type="number" min={1} placeholder="min" defaultValue={f.minLen ?? ''} />
          <span className="muted">–</span>
          <input name="maxLen" type="number" min={1} placeholder="max" defaultValue={f.maxLen ?? ''} />
        </div>
        <div className="grp"><label>điểm ≥</label><input name="minScore" type="number" min={0} max={100} defaultValue={f.minScore ?? ''} /></div>
        <div className="grp"><input className="q" name="keywords" defaultValue={f.keywords?.join(', ') ?? ''} placeholder="từ khóa: shop, pay" /></div>
        <div className="grp">
          <label><input type="checkbox" name="channels" value="email" defaultChecked={ch.includes('email')} /> email</label>
          <label><input type="checkbox" name="channels" value="telegram" defaultChecked={ch.includes('telegram')} /> telegram</label>
        </div>
        <button className="go" type="submit">Lưu</button>
      </form>

      <div className="count">Đang khớp {matching.length} tên miền (xem trước domain sẽ được alert)</div>
      <table>
        <thead>
          <tr><th style={{ width: 44 }}>điểm</th><th>tên miền</th><th style={{ width: 60 }}>tuổi</th><th style={{ width: 80 }}></th></tr>
        </thead>
        <tbody>
          {matching.slice(0, 50).map((r) => (
            <tr key={r.name}>
              <td className="score">{r.score}<span className="bar" style={{ width: `${r.score / 2}px` }} /></td>
              <td><span className="name">{r.label}</span><span className="tld">.{r.tldType}</span></td>
              <td className="muted">{r.ageYears}y</td>
              <td><CheckButton domain={r.name} cached={r.dnsStatus} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
