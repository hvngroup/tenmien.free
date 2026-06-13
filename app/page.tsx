import { listDomains, countDomains, tldFacets, type FeedFilter } from '../src/db/queries';
import { getCurrentUser } from '../src/lib/auth';
import { listFavoriteNames } from '../src/db/favorites';
import { CheckButton } from './CheckButton';
import { FeedToolbar } from './FeedToolbar';
import { AiFilter } from './AiFilter';
import { AnalyzeButton } from './AnalyzeButton';
import { FavButton } from './FavButton';
import { FollowFilterButton } from './FollowFilterButton';
import { TopNav } from './TopNav';
import { Brand } from './Brand';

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

function parseFilter(sp: SP): FeedFilter {
  const tld = str(sp.tld);
  const num = (v: string | undefined) => (v && v !== '' ? Number(v) : undefined);
  const sortRaw = str(sp.sort);
  const dnsRaw = str(sp.dns);
  const sinceRaw = str(sp.since);
  const kw = str(sp.kw);
  return {
    tld: tld ? tld.split(',').filter(Boolean) : undefined,
    minLen: num(str(sp.minLen)),
    maxLen: num(str(sp.maxLen)),
    minScore: num(str(sp.minScore)),
    maxScore: num(str(sp.maxScore)),
    minAge: num(str(sp.minAge)),
    maxAge: num(str(sp.maxAge)),
    keywords: kw ? kw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    q: str(sp.q) || undefined,
    // MẶC ĐỊNH = còn trống (available). dns=all → bỏ lọc (xem tất cả); dns=taken → đã đăng ký.
    dnsStatus: dnsRaw === 'taken' ? 'taken' : dnsRaw === 'all' ? undefined : 'available',
    since: sinceRaw === 'today' || sinceRaw === '7d' || sinceRaw === '30d' || sinceRaw === '90d' ? sinceRaw : undefined,
    sort: sortRaw === 'newest' || sortRaw === 'age' ? sortRaw : 'score',
  };
}

const HREF_KEYS = ['tld', 'minLen', 'maxLen', 'minScore', 'maxScore', 'minAge', 'maxAge', 'kw', 'q', 'dns', 'since', 'sort', 'page'] as const;
function buildHref(sp: SP, o: Partial<Record<(typeof HREF_KEYS)[number], string | undefined>>): string {
  const p = new URLSearchParams();
  for (const k of HREF_KEYS) {
    const v = k in o ? o[k] : str(sp[k]);
    if (v) p.set(k, v);
  }
  const qs = p.toString();
  return qs ? `/?${qs}` : '/';
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f = parseFilter(sp);
  const page = Math.max(1, Number(str(sp.page) ?? 1) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const [rows, total, facets, todayCount] = await Promise.all([
    listDomains({ ...f, limit: PAGE_SIZE, offset }),
    countDomains(f),
    tldFacets(),
    countDomains({ since: 'today', dnsStatus: 'available' }), // "mới hôm nay" = còn trống, khớp mặc định
  ]);
  const user = await getCurrentUser();
  const favSet = user ? await listFavoriteNames(user.id) : new Set<string>();
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + rows.length, total);
  const advActive = !!(
    f.tld?.length || f.keywords?.length || f.minLen != null || f.maxLen != null ||
    f.minScore != null || f.maxScore != null || f.minAge != null || f.maxAge != null
  );
  const sinceLabel =
    f.since === 'today' ? 'hôm nay'
    : f.since === '7d' ? '7 ngày qua'
    : f.since === '30d' ? '30 ngày qua'
    : f.since === '90d' ? '3 tháng qua'
    : 'tất cả';

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <Brand h1 />
          <div className="sub">Tên miền .vn vừa được giải phóng (free) từ VNNIC.</div>
          <div className="headstat">
            <b>{total.toLocaleString('vi-VN')}</b> tên miền
            {todayCount > 0 ? <> · <a className="today" href="/?since=today">{todayCount.toLocaleString('vi-VN')} mới hôm nay</a></> : null}
          </div>
        </div>
        <TopNav user={user} active="feed" />
      </div>

      {/* AI Smart Filter: mô tả tự nhiên → bộ lọc */}
      <AiFilter />
      {str(sp.ai) ? (
        <div className="ai-applied">✦ AI đã hiểu: <b>{str(sp.ai)}</b> · <a href="/">xóa lọc</a></div>
      ) : null}
      {advActive || str(sp.ai) || f.q || str(sp.dns) || f.since ? (
        <div className="followbar">
          <span className="muted">Lưu bộ lọc này thành watchlist để theo dõi domain mới khớp.</span>
          <FollowFilterButton
            filter={{ tld: f.tld, keywords: f.keywords, minLen: f.minLen, maxLen: f.maxLen, minScore: f.minScore, maxScore: f.maxScore, minAge: f.minAge, maxAge: f.maxAge, dnsStatus: f.dnsStatus, sort: f.sort }}
            label={str(sp.ai) || (f.q ? `chứa "${f.q}"` : 'Lọc tuỳ chỉnh')}
            loggedIn={!!user}
          />
        </div>
      ) : null}

      {/* Khu vực lọc GỘP: tìm + sort + ngày + trạng thái + bộ lọc nâng cao */}
      <FeedToolbar facets={facets} />

      <div className="metarow">
        <div>Hiển thị <b>{from}–{to}</b> trong <b>{total.toLocaleString('vi-VN')}</b> tên miền · {sinceLabel} · trang {page}/{totalPages}</div>
      </div>

      <div className="list">
        {rows.map((r, i) => {
          const shown = r.aiBrandability ?? r.score; // ưu tiên brandability AI nếu đã chấm
          const tr = tier(shown);
          return (
            <div className="row" key={r.name}>
              <div className="idx">{offset + i + 1}</div>
              <div className="dom">
                <div className="name">
                  <a className="dlink" href={`/d/${encodeURIComponent(r.name)}`}>
                    {r.label}<span className="tld">.{r.tldType}</span>
                  </a>
                  <AnalyzeButton domain={r.name} score={r.score} />
                </div>
                <div className="meta">free {fmtDate(r.freedAt)} · {r.ageYears} năm tuổi</div>
              </div>
              <div className="score">
                <span className={`t-${tr}`}>{shown}</span>
                {r.aiBrandability != null ? <span className="ai-mark" title="Brandability do AI chấm">✦</span> : null}
              </div>
              <div className="status">
                <CheckButton domain={r.name} cached={r.dnsStatus} />
              </div>
              <div className="fav">
                <FavButton domain={r.name} initial={favSet.has(r.name)} loggedIn={!!user} />
              </div>
            </div>
          );
        })}
        {rows.length === 0 ? <div className="muted" style={{ padding: 32, textAlign: 'center' }}>Không có tên miền nào khớp.</div> : null}
      </div>

      {totalPages > 1 ? (
        <div className="pager">
          {page > 1 ? <a className="btn" href={buildHref(sp, { page: String(page - 1) })}>← trước</a> : <span className="btn off">← trước</span>}
          <span>trang {page} / {totalPages}</span>
          {page < totalPages ? <a className="btn" href={buildHref(sp, { page: String(page + 1) })}>sau →</a> : <span className="btn off">sau →</span>}
        </div>
      ) : null}
    </div>
  );
}
