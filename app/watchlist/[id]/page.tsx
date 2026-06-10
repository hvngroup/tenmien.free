import Link from 'next/link';
import { getCurrentUser } from '../../../src/lib/auth';
import { getSubscription } from '../../../src/db/watchlist';
import { listDomains } from '../../../src/db/queries';
import type { DomainFilter } from '../../../src/core/filter';
import { updateWatchlistAction } from '../actions';
import { CheckButton } from '../../CheckButton';
import { WhyButton } from '../../WhyButton';

export const dynamic = 'force-dynamic';

function fmtDate(d: Date | null): string {
  if (!d) return '';
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
}
function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo';
}

export default async function WatchlistDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="wrap">
        <div className="head"><div><div className="brand">tênmiềnfree<span className="dot">.vn</span></div></div></div>
        <p className="muted">Cần <Link href="/login">đăng nhập</Link>.</p>
      </div>
    );
  }
  const sub = await getSubscription(user.id, Number(id));
  if (!sub) {
    return (
      <div className="wrap">
        <div className="head"><div><div className="brand">tênmiềnfree<span className="dot">.vn</span></div></div><div className="headcta"><a className="btn" href="/watchlist">← Watchlist</a></div></div>
        <h1 style={{ fontSize: 20 }}>Không tìm thấy</h1>
        <p className="muted">Watchlist này không tồn tại hoặc không thuộc về bạn.</p>
      </div>
    );
  }

  const f = sub.filter as DomainFilter;
  const ch = sub.channels as string[];
  const matching = await listDomains({
    tld: f.tld, minLen: f.minLen, maxLen: f.maxLen, minScore: f.minScore, keywords: f.keywords,
    sort: 'score', limit: 100,
  });

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiềnfree<span className="dot">.vn</span></div>
          <div className="sub">Sửa watchlist · xem trước tên miền sẽ được alert.</div>
        </div>
        <div className="headcta"><a className="btn" href="/watchlist">← Watchlist</a></div>
      </div>

      <h1 style={{ fontSize: 22, margin: '8px 0 14px' }}>{sub.label}</h1>

      <form className="wl-form" action={updateWatchlistAction}>
        <input type="hidden" name="id" value={sub.id} />
        <input name="label" defaultValue={sub.label} placeholder="Tên watchlist" className="wl-label" />
        <div className="wl-grid">
          <label>đuôi<input name="tld" defaultValue={f.tld?.join(', ') ?? ''} placeholder="vn, com.vn" /></label>
          <label>từ khóa<input name="keywords" defaultValue={f.keywords?.join(', ') ?? ''} placeholder="bank, pay" /></label>
          <label>độ dài min<input name="minLen" type="number" min={1} defaultValue={f.minLen ?? ''} /></label>
          <label>độ dài max<input name="maxLen" type="number" min={1} defaultValue={f.maxLen ?? ''} /></label>
          <label>điểm ≥<input name="minScore" type="number" min={0} max={100} defaultValue={f.minScore ?? ''} /></label>
        </div>
        <div className="wl-channels">
          <label><input type="checkbox" name="channels" value="email" defaultChecked={ch.includes('email')} /> email</label>
          <label><input type="checkbox" name="channels" value="telegram" defaultChecked={ch.includes('telegram')} /> telegram</label>
          <button className="btn primary" type="submit">Lưu</button>
        </div>
      </form>

      <div className="metarow" style={{ marginTop: 18 }}>
        <div>Đang khớp <b>{matching.length}</b> tên miền · xem trước domain sẽ được alert</div>
      </div>

      <div className="list">
        {matching.map((r, i) => {
          const tr = tier(r.score);
          return (
            <div className="row" key={r.name}>
              <div className="idx">{i + 1}</div>
              <div className="dom">
                <div className="name">{r.label}<span className="tld">.{r.tldType}</span></div>
                <div className="meta">free {fmtDate(r.freedAt)} · {r.ageYears} năm tuổi</div>
              </div>
              <div className="age">{r.ageYears}y</div>
              <div className="score">
                <div className="num"><span className={`t-${tr}`}>{r.score}</span><WhyButton name={r.name} score={r.score} reasons={r.reasons ?? []} compact /></div>
                <div className="bar"><i className={`bar-${tr}`} style={{ width: `${r.score}%` }} /></div>
              </div>
              <div className="act"><CheckButton domain={r.name} cached={r.dnsStatus} /></div>
            </div>
          );
        })}
        {matching.length === 0 ? <div className="muted" style={{ padding: 24, textAlign: 'center' }}>Chưa có tên miền nào khớp tiêu chí này.</div> : null}
      </div>
    </div>
  );
}
