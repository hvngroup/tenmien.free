import Link from 'next/link';
import { getCurrentUser } from '../../src/lib/auth';
import { type FeedRow } from '../../src/db/queries';
import { listWatchlists, watchlistTop, type Watchlist } from '../../src/db/lists';
import { WatchlistCreate, WatchlistControls } from '../WatchlistUI';
import { FavButton } from '../FavButton';
import { CheckButton } from '../CheckButton';
import { WhyButton } from '../WhyButton';
import { AnalyzeButton } from '../AnalyzeButton';

export const dynamic = 'force-dynamic';

function fmtDate(d: Date | null): string {
  if (!d) return '';
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
}
function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo';
}

function Row({ r, i }: { r: FeedRow; i: number }) {
  const shown = r.aiBrandability ?? r.score;
  const tr = tier(shown);
  return (
    <div className="row">
      <div className="idx">{i + 1}</div>
      <div className="dom">
        <div className="name">
          {r.label}<span className="tld">.{r.tldType}</span>
          <AnalyzeButton domain={r.name} score={r.score} />
        </div>
        <div className="meta">free {fmtDate(r.freedAt)} · {r.ageYears} năm tuổi</div>
      </div>
      <div className="age">{r.ageYears}y</div>
      <div className="score">
        <div className="num">
          <span className={`t-${tr}`}>{shown}</span>
          {r.aiBrandability != null ? <span className="ai-mark">✦</span> : null}
          <WhyButton name={r.name} score={r.score} reasons={r.reasons ?? []} compact />
        </div>
        <div className="bar"><i className={`bar-${tr}`} style={{ width: `${shown}%` }} /></div>
      </div>
      <div className="act">
        <FavButton domain={r.name} initial loggedIn />
        <CheckButton domain={r.name} cached={r.dnsStatus} />
      </div>
    </div>
  );
}

function Header() {
  return (
    <div className="head">
      <div>
        <div className="brand">tênmiền<span className="dot">.free</span></div>
        <div className="sub">Watchlist của bạn — chọn 1 cái nhận email top 10 mỗi ngày.</div>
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
        <h1 style={{ fontSize: 22 }}>Cần đăng nhập</h1>
        <p className="muted">
          Watchlist chỉ dùng được sau khi <Link href="/login">đăng nhập qua email</Link>.
        </p>
      </div>
    );
  }

  const lists = await listWatchlists(user.id);
  const tops = await Promise.all(lists.map((wl) => watchlistTop(user.id, wl, 10)));
  const cards = lists.map((wl, idx): { wl: Watchlist; top: FeedRow[] } => ({ wl, top: tops[idx]! }));

  return (
    <div className="wrap">
      <Header />
      <p className="muted" style={{ marginTop: -6, marginBottom: 16 }}>{user.email}</p>

      <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>✦ Tạo watchlist bằng AI</h2>
      <p className="muted" style={{ marginTop: 0 }}>Mô tả loại domain — AI tự lọc. Watchlist được chọn 📧 sẽ gửi top 10 qua email mỗi ngày.</p>
      <WatchlistCreate />

      {cards.map(({ wl, top }) => (
        <div key={wl.id} className="wl-block">
          <div className="wl-blockhead">
            <div className="wl-bname">
              <Link href={`/watchlist/${wl.slug}`}>{wl.type === 'favorite' ? '★' : '✦'} {wl.label}</Link>
              <span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>({wl.type === 'favorite' ? 'yêu thích' : 'AI'})</span>
            </div>
            <WatchlistControls id={wl.id} type={wl.type} alertEnabled={wl.alertEnabled} />
          </div>
          <details open={wl.alertEnabled || cards.length <= 2}>
            <summary className="wl-summary">Xem top {Math.min(10, top.length)} ({top.length})</summary>
            <div className="list">
              {top.map((r, i) => <Row key={r.name} r={r} i={i} />)}
              {top.length === 0 ? (
                <div className="muted" style={{ padding: 18, textAlign: 'center' }}>
                  {wl.type === 'favorite' ? <>Chưa có domain ★. Bấm ☆ trên <Link href="/">feed</Link>.</> : 'Chưa có domain khớp.'}
                </div>
              ) : null}
            </div>
          </details>
        </div>
      ))}
    </div>
  );
}
