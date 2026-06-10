import { listDomains, countDomains, tldFacets, type FeedFilter } from '../src/db/queries';
import { getCurrentUser } from '../src/lib/auth';
import { listFavoriteNames } from '../src/db/favorites';
import { CheckButton } from './CheckButton';
import { WhyButton } from './WhyButton';
import { FeedToolbar } from './FeedToolbar';
import { AiFilter } from './AiFilter';
import { AnalyzeButton } from './AnalyzeButton';
import { FavButton } from './FavButton';
import { FollowFilterButton } from './FollowFilterButton';
import { TopNav } from './TopNav';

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
    dnsStatus: dnsRaw === 'taken' || dnsRaw === 'available' ? dnsRaw : undefined,
    since: sinceRaw === 'today' || sinceRaw === '7d' ? sinceRaw : undefined,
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
    countDomains({ since: 'today' }),
  ]);
  const user = await getCurrentUser();
  const favSet = user ? await listFavoriteNames(user.id) : new Set<string>();
  const active = new Set(f.tld ?? []);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + rows.length, total);
  const advCount = [
    f.tld?.length, f.keywords?.length,
    f.minLen != null || f.maxLen != null,
    f.minScore != null || f.maxScore != null,
    f.minAge != null || f.maxAge != null,
  ].filter(Boolean).length;
  const advActive = advCount > 0;

  const statusTabs = [
    { key: undefined, label: 'tất cả' },
    { key: 'available', label: 'còn trống' },
    { key: 'taken', label: 'đã đăng ký' },
  ] as const;
  const sinceLabel = f.since === 'today' ? 'hôm nay' : f.since === '7d' ? '7 ngày qua' : '30 ngày qua';

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="brand">tênmiền<span className="dot">.free</span></div>
          <div className="sub">Tên miền .vn vừa giải phóng (free) từ VNNIC — chấm điểm + brandability AI tự động.</div>
        </div>
        <TopNav user={user} active="feed" />
      </div>

      <div className="hero">
        <div className="big">{total.toLocaleString('vi-VN')} <small>tên miền</small></div>
        {todayCount > 0 ? <span className="today">{todayCount.toLocaleString('vi-VN')} mới hôm nay</span> : null}
      </div>

      {/* AI Smart Filter: mô tả tự nhiên → bộ lọc */}
      <AiFilter />
      {str(sp.ai) ? (
        <div className="ai-applied">✦ AI đã hiểu: <b>{str(sp.ai)}</b> · <a href="/">xóa lọc</a></div>
      ) : null}
      {advActive || str(sp.ai) || f.q || f.dnsStatus || f.since ? (
        <div className="followbar">
          <span className="muted">Lưu bộ lọc này thành watchlist để theo dõi domain mới khớp.</span>
          <FollowFilterButton
            filter={{ tld: f.tld, keywords: f.keywords, minLen: f.minLen, maxLen: f.maxLen, minScore: f.minScore, maxScore: f.maxScore, minAge: f.minAge, maxAge: f.maxAge, dnsStatus: f.dnsStatus, sort: f.sort }}
            label={str(sp.ai) || (f.q ? `chứa "${f.q}"` : 'Lọc tuỳ chỉnh')}
            loggedIn={!!user}
          />
        </div>
      ) : null}

      {/* Search real-time + cửa sổ ngày + sort (client) */}
      <FeedToolbar />

      <details className="adv" open={advActive}>
        <summary className="adv-sum">
          <span className="adv-gear">⚙</span>
          <span>Bộ lọc nâng cao</span>
          {advCount > 0 ? <span className="adv-badge">{advCount}</span> : null}
          <span className="adv-chev">▾</span>
        </summary>
        <form className="advbody" method="get">
          {/* TLD: dropdown gọn thay vì hàng chip dài */}
          <details className="tld-dd">
            <summary>đuôi{f.tld?.length ? ` · ${f.tld.length} chọn` : ''} ▾</summary>
            <div className="tld-pop">
              {facets.slice(0, 16).map((fc) => {
                const cur = new Set(f.tld ?? []);
                cur.has(fc.tld) ? cur.delete(fc.tld) : cur.add(fc.tld);
                return (
                  <a key={fc.tld} className={`chip${active.has(fc.tld) ? ' on' : ''}`} href={buildHref(sp, { tld: cur.size ? [...cur].join(',') : undefined, page: undefined })}>
                    .{fc.tld} <span className="muted">{fc.n}</span>
                  </a>
                );
              })}
            </div>
          </details>
          <div className="grp"><label>độ dài</label>
            <input name="minLen" type="number" min={1} placeholder="min" defaultValue={str(sp.minLen) ?? ''} />
            <span className="muted">–</span>
            <input name="maxLen" type="number" min={1} placeholder="max" defaultValue={str(sp.maxLen) ?? ''} />
          </div>
          <div className="grp"><label>tuổi (năm)</label>
            <input name="minAge" type="number" min={0} placeholder="min" defaultValue={str(sp.minAge) ?? ''} />
            <span className="muted">–</span>
            <input name="maxAge" type="number" min={0} placeholder="max" defaultValue={str(sp.maxAge) ?? ''} />
          </div>
          <div className="grp"><label>điểm</label>
            <input name="minScore" type="number" min={0} max={100} placeholder="min" defaultValue={str(sp.minScore) ?? ''} />
            <span className="muted">–</span>
            <input name="maxScore" type="number" min={0} max={100} placeholder="max" defaultValue={str(sp.maxScore) ?? ''} />
          </div>
          {f.tld?.length ? <input type="hidden" name="tld" value={f.tld.join(',')} /> : null}
          {f.keywords?.length ? <input type="hidden" name="kw" value={f.keywords.join(',')} /> : null}
          {f.dnsStatus ? <input type="hidden" name="dns" value={f.dnsStatus} /> : null}
          {f.since ? <input type="hidden" name="since" value={f.since} /> : null}
          {str(sp.q) ? <input type="hidden" name="q" value={str(sp.q)} /> : null}
          {f.sort !== 'score' ? <input type="hidden" name="sort" value={f.sort} /> : null}
          <button className="go" type="submit">Áp dụng</button>
          {advCount > 0 ? (
            <a className="adv-clear" href={buildHref(sp, { tld: undefined, minLen: undefined, maxLen: undefined, minScore: undefined, maxScore: undefined, minAge: undefined, maxAge: undefined, kw: undefined, page: undefined })}>✕ Xóa lọc</a>
          ) : null}
        </form>
      </details>

      <div className="metarow">
        <div>Hiển thị <b>{from}–{to}</b> trong <b>{total.toLocaleString('vi-VN')}</b> tên miền · {sinceLabel} · trang {page}/{totalPages}</div>
        <div className="statustabs">
          {statusTabs.map((t) => (
            <a key={t.label} className={(f.dnsStatus ?? undefined) === t.key ? 'on' : ''} href={buildHref(sp, { dns: t.key, page: undefined })}>{t.label}</a>
          ))}
        </div>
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
                  {r.label}<span className="tld">.{r.tldType}</span>
                  <AnalyzeButton domain={r.name} score={r.score} />
                </div>
                <div className="meta">free {fmtDate(r.freedAt)} · {r.ageYears} năm tuổi</div>
              </div>
              <div className="age">{r.ageYears}y</div>
              <div className="score">
                <div className="num">
                  <span className={`t-${tr}`}>{shown}</span>
                  {r.aiBrandability != null ? <span className="ai-mark" title="Brandability do AI chấm">✦</span> : null}
                  <WhyButton name={r.name} score={r.score} reasons={r.reasons ?? []} compact />
                </div>
                <div className="bar"><i className={`bar-${tr}`} style={{ width: `${shown}%` }} /></div>
              </div>
              <div className="act">
                <CheckButton domain={r.name} cached={r.dnsStatus} />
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
