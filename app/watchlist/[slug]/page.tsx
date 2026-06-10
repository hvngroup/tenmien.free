import Link from 'next/link';
import { getCurrentUser } from '../../../src/lib/auth';
import { listDomains, countDomains, listByNames, type FeedRow, type FeedFilter } from '../../../src/db/queries';
import { getWatchlistBySlug } from '../../../src/db/lists';
import { listFavoriteNames } from '../../../src/db/favorites';
import { WatchlistControls } from '../../WatchlistUI';
import { FavButton } from '../../FavButton';
import { CheckButton } from '../../CheckButton';
import { WhyButton } from '../../WhyButton';
import { AnalyzeButton } from '../../AnalyzeButton';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 50;
type SP = Record<string, string | string[] | undefined>;

function str(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
function fmtDate(d: Date | null): string {
  if (!d) return '';
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
}
function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo';
}
function rank(r: FeedRow): number {
  return r.aiBrandability ?? r.score;
}

function Row({ r, i }: { r: FeedRow; i: number }) {
  const shown = rank(r);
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

export default async function WatchlistDetail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SP>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="wrap">
        <div className="head"><div><div className="brand">tênmiền<span className="dot">.free</span></div></div></div>
        <p className="muted">Cần <Link href="/login">đăng nhập</Link>.</p>
      </div>
    );
  }
  const wl = await getWatchlistBySlug(user.id, slug);
  if (!wl) {
    return (
      <div className="wrap">
        <div className="head"><div><div className="brand">tênmiền<span className="dot">.free</span></div></div><div className="headcta"><a className="btn" href="/watchlist">← Theo dõi</a></div></div>
        <h1 style={{ fontSize: 20 }}>Không tìm thấy watchlist</h1>
        <p className="muted">Link không hợp lệ hoặc không thuộc về bạn.</p>
      </div>
    );
  }

  const sortRaw = str(sp.sort);
  const sort: 'score' | 'age' | 'newest' = sortRaw === 'age' || sortRaw === 'newest' ? sortRaw : 'score';
  const page = Math.max(1, Number(str(sp.page) ?? 1) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  let rows: FeedRow[];
  let total: number;
  if (wl.type === 'ai') {
    const f: FeedFilter = { ...(wl.filter ?? {}), sort, limit: PAGE_SIZE, offset };
    [rows, total] = await Promise.all([listDomains(f), countDomains(wl.filter ?? {})]);
  } else {
    const names = [...(await listFavoriteNames(user.id))];
    const all = await listByNames(names);
    const sorted = all.sort((a, b) =>
      sort === 'age'
        ? b.ageYears - a.ageYears
        : sort === 'newest'
          ? (b.freedAt?.getTime() ?? 0) - (a.freedAt?.getTime() ?? 0)
          : rank(b) - rank(a),
    );
    total = sorted.length;
    rows = sorted.slice(offset, offset + PAGE_SIZE);
  }
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (o: { sort?: string; page?: string }) => {
    const p = new URLSearchParams();
    const s = o.sort ?? sort;
    if (s !== 'score') p.set('sort', s);
    const pg = o.page ?? String(page);
    if (pg !== '1') p.set('page', pg);
    const qs = p.toString();
    return `/watchlist/${slug}${qs ? `?${qs}` : ''}`;
  };
  const sorts = [{ k: 'score', l: 'Điểm AI' }, { k: 'age', l: 'Tuổi' }, { k: 'newest', l: 'Mới' }] as const;

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiền<span className="dot">.free</span></div>
          <div className="sub">Watchlist · danh sách như feed.</div>
        </div>
        <div className="headcta">
          <a className="btn" href="/watchlist">← Theo dõi</a>
          <a className="btn" href="/">Feed</a>
        </div>
      </div>

      <div className="wl-blockhead" style={{ marginTop: 4 }}>
        <h1 style={{ fontSize: 22, margin: 0 }}>{wl.type === 'favorite' ? '★' : '✦'} {wl.label}</h1>
        <WatchlistControls id={wl.id} type={wl.type} alertEnabled={wl.alertEnabled} />
      </div>

      <div className="metarow">
        <div><b>{total.toLocaleString('vi-VN')}</b> tên miền · trang {page}/{totalPages}</div>
        <div className="statustabs">
          {sorts.map((s) => (
            <a key={s.k} className={sort === s.k ? 'on' : ''} href={href({ sort: s.k, page: '1' })}>{s.l}</a>
          ))}
        </div>
      </div>

      <div className="list">
        {rows.map((r, i) => <Row key={r.name} r={r} i={offset + i} />)}
        {rows.length === 0 ? (
          <div className="muted" style={{ padding: 28, textAlign: 'center' }}>
            {wl.type === 'favorite' ? <>Chưa có domain ★. Bấm ☆ trên <Link href="/">feed</Link>.</> : 'Chưa có domain khớp.'}
          </div>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <div className="pager">
          {page > 1 ? <a className="btn" href={href({ page: String(page - 1) })}>← trước</a> : <span className="btn off">← trước</span>}
          <span>trang {page} / {totalPages}</span>
          {page < totalPages ? <a className="btn" href={href({ page: String(page + 1) })}>sau →</a> : <span className="btn off">sau →</span>}
        </div>
      ) : null}
    </div>
  );
}
