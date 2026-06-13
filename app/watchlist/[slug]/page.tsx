import Link from 'next/link';
import { getCurrentUser } from '../../../src/lib/auth';
import { listDomains, countDomains, listByNames, tldFacets, type FeedRow } from '../../../src/db/queries';
import { getWatchlistBySlug } from '../../../src/db/lists';
import { listFavoriteNames } from '../../../src/db/favorites';
import { str, mergeWatchlistFilter, matchesFilter, type SP } from '../../feed-filter';
import { FeedToolbar } from '../../FeedToolbar';
import { WatchlistControls } from '../../WatchlistUI';
import { FavButton } from '../../FavButton';
import { CheckButton } from '../../CheckButton';
import { AnalyzeButton } from '../../AnalyzeButton';
import { TopNav } from '../../TopNav';
import { Brand } from '../../Brand';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 50;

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
      <div className="score">
        <span className={`t-${tr}`}>{shown}</span>
        {r.aiBrandability != null ? <span className="ai-mark">✦</span> : null}
      </div>
      <div className="status">
        <CheckButton domain={r.name} cached={r.dnsStatus} />
      </div>
      <div className="fav">
        <FavButton domain={r.name} initial loggedIn />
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
        <div className="head"><div><Brand /></div></div>
        <p className="muted">Cần <Link href="/login">đăng nhập</Link>.</p>
      </div>
    );
  }
  const wl = await getWatchlistBySlug(user.id, slug);
  if (!wl) {
    return (
      <div className="wrap">
        <div className="head"><div><Brand /></div><div className="headcta"><a className="btn" href="/watchlist">← Theo dõi</a></div></div>
        <h1 style={{ fontSize: 20 }}>Không tìm thấy watchlist</h1>
        <p className="muted">Link không hợp lệ hoặc không thuộc về bạn.</p>
      </div>
    );
  }

  // gộp filter ĐÃ LƯU của watchlist + bộ lọc người dùng đặt trên thanh công cụ
  const f = mergeWatchlistFilter(wl.filter ?? {}, sp);
  const sort = f.sort ?? 'score';
  const page = Math.max(1, Number(str(sp.page) ?? 1) || 1);
  const offset = (page - 1) * PAGE_SIZE;
  const facets = await tldFacets();

  let rows: FeedRow[];
  let total: number;
  if (wl.type === 'ai') {
    [rows, total] = await Promise.all([
      listDomains({ ...f, limit: PAGE_SIZE, offset }),
      countDomains(f),
    ]);
  } else {
    // favorite ★: lọc trong bộ nhớ (không query SQL theo tên được)
    const names = [...(await listFavoriteNames(user.id))];
    const all = (await listByNames(names)).filter((r) => matchesFilter(r, f));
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
  // pager giữ NGUYÊN mọi filter hiện tại, chỉ đổi page
  const pageHref = (pg: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const val = str(v);
      if (val && k !== 'page') p.set(k, val);
    }
    if (pg > 1) p.set('page', String(pg));
    const qs = p.toString();
    return `/watchlist/${slug}${qs ? `?${qs}` : ''}`;
  };

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <Brand />
          <div className="sub">Watchlist · danh sách như feed.</div>
        </div>
        <TopNav user={user} active="watchlist" />
      </div>

      <div className="wl-blockhead" style={{ marginTop: 4 }}>
        <h1 style={{ fontSize: 22, margin: 0 }}>{wl.type === 'favorite' ? '★' : '✦'} {wl.label}</h1>
        <WatchlistControls id={wl.id} type={wl.type} alertEnabled={wl.alertEnabled} />
      </div>

      <FeedToolbar facets={facets} basePath={`/watchlist/${slug}`} />

      <div className="metarow">
        <div><b>{total.toLocaleString('vi-VN')}</b> tên miền · trang {page}/{totalPages}</div>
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
          {page > 1 ? <a className="btn" href={pageHref(page - 1)}>← trước</a> : <span className="btn off">← trước</span>}
          <span>trang {page} / {totalPages}</span>
          {page < totalPages ? <a className="btn" href={pageHref(page + 1)}>sau →</a> : <span className="btn off">sau →</span>}
        </div>
      ) : null}
    </div>
  );
}
