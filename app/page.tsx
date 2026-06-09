import { listDomains, countDomains, tldFacets, type FeedFilter } from '../src/db/queries';
import { CheckButton } from './CheckButton';
import { WhyButton } from './WhyButton';

export const dynamic = 'force-dynamic'; // luôn đọc DB mới

const PAGE_SIZE = 50;
type SP = Record<string, string | string[] | undefined>;

function str(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseFilter(sp: SP): FeedFilter {
  const tld = str(sp.tld);
  const num = (v: string | undefined) => (v && v !== '' ? Number(v) : undefined);
  const sortRaw = str(sp.sort);
  const dnsRaw = str(sp.dns);
  const sinceRaw = str(sp.since);
  return {
    tld: tld ? tld.split(',').filter(Boolean) : undefined,
    minLen: num(str(sp.minLen)),
    maxLen: num(str(sp.maxLen)),
    minScore: num(str(sp.minScore)),
    q: str(sp.q) || undefined,
    dnsStatus: dnsRaw === 'taken' || dnsRaw === 'available' ? dnsRaw : undefined,
    since: sinceRaw === 'today' || sinceRaw === '7d' ? sinceRaw : undefined,
    sort: sortRaw === 'newest' || sortRaw === 'age' ? sortRaw : 'score',
  };
}

const HREF_KEYS = ['tld', 'minLen', 'maxLen', 'minScore', 'q', 'dns', 'since', 'sort', 'page'] as const;

function fmtDate(d: Date | null): string {
  if (!d) return '';
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
}

/** Build URL giữ nguyên param hiện tại + ghi đè (undefined = bỏ param). Shareable. */
function buildHref(sp: SP, overrides: Partial<Record<(typeof HREF_KEYS)[number], string | undefined>>): string {
  const params = new URLSearchParams();
  for (const k of HREF_KEYS) {
    const v = k in overrides ? overrides[k] : str(sp[k]);
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f = parseFilter(sp);
  const page = Math.max(1, Number(str(sp.page) ?? 1) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const [rows, total, facets] = await Promise.all([
    listDomains({ ...f, limit: PAGE_SIZE, offset }),
    countDomains(f),
    tldFacets(),
  ]);
  const active = new Set(f.tld ?? []);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + rows.length, total);

  const dnsTabs: { key: string | undefined; label: string }[] = [
    { key: undefined, label: 'tất cả' },
    { key: 'available', label: 'chưa đăng ký' },
    { key: 'taken', label: 'đã đăng ký' },
  ];
  const sinceTabs: { key: string | undefined; label: string }[] = [
    { key: 'today', label: 'hôm nay' },
    { key: '7d', label: '7 ngày' },
    { key: undefined, label: '30 ngày' },
  ];

  return (
    <div className="wrap">
      <header className="top">
        <h1>VNDrop</h1>
        <p>
          Tên miền .vn vừa được giải phóng từ VNNIC, đã chấm điểm. Lọc theo đuôi, độ dài, trạng thái.
          {' · '}<a href="/watchlist">Watchlist của tôi →</a>
        </p>
      </header>

      <form className="filters" method="get">
        <div className="grp">
          {facets.slice(0, 8).map((fc) => {
            const cur = new Set(f.tld ?? []);
            cur.has(fc.tld) ? cur.delete(fc.tld) : cur.add(fc.tld);
            return (
              <a
                key={fc.tld}
                className={`chip${active.has(fc.tld) ? ' on' : ''}`}
                href={buildHref(sp, { tld: cur.size ? [...cur].join(',') : undefined, page: undefined })}
              >
                .{fc.tld} <span className="muted">{fc.n}</span>
              </a>
            );
          })}
        </div>
        {f.tld?.length ? <input type="hidden" name="tld" value={f.tld.join(',')} /> : null}
        {f.dnsStatus ? <input type="hidden" name="dns" value={f.dnsStatus} /> : null}
        {f.since ? <input type="hidden" name="since" value={f.since} /> : null}
        <div className="grp">
          <label>độ dài</label>
          <input name="minLen" type="number" min={1} placeholder="min" defaultValue={str(sp.minLen) ?? ''} />
          <span className="muted">–</span>
          <input name="maxLen" type="number" min={1} placeholder="max" defaultValue={str(sp.maxLen) ?? ''} />
        </div>
        <div className="grp">
          <label>điểm ≥</label>
          <input name="minScore" type="number" min={0} max={100} placeholder="0" defaultValue={str(sp.minScore) ?? ''} />
        </div>
        <div className="grp">
          <input className="q" name="q" placeholder="từ khóa…" defaultValue={str(sp.q) ?? ''} />
        </div>
        <div className="grp">
          <label>sắp xếp</label>
          <select name="sort" defaultValue={f.sort}>
            <option value="score">điểm cao</option>
            <option value="age">tuổi cao</option>
            <option value="newest">mới nhất</option>
          </select>
        </div>
        <button className="go" type="submit">Lọc</button>
      </form>

      {/* Lọc theo khoảng thời gian free + trạng thái đăng ký */}
      <div className="grp" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        <label>giải phóng</label>
        {sinceTabs.map((t) => (
          <a
            key={t.label}
            className={`chip${(f.since ?? undefined) === t.key ? ' on' : ''}`}
            href={buildHref(sp, { since: t.key, page: undefined })}
          >
            {t.label}
          </a>
        ))}
        <span style={{ width: 16 }} />
        <label>trạng thái</label>
        {dnsTabs.map((t) => (
          <a
            key={t.label}
            className={`chip${(f.dnsStatus ?? undefined) === t.key ? ' on' : ''}`}
            href={buildHref(sp, { dns: t.key, page: undefined })}
          >
            {t.label}
          </a>
        ))}
      </div>

      <div className="count">
        <b>{total.toLocaleString('vi-VN')}</b> tên miền · hiển thị {from}–{to} · trang {page}/{totalPages} ·{' '}
        {f.sort === 'newest' ? 'mới nhất' : f.sort === 'age' ? 'tuổi cao nhất' : 'điểm cao nhất'}
      </div>

      <table>
        <thead>
          <tr>
            <th style={{ width: 40 }}>#</th>
            <th>tên miền</th>
            <th style={{ width: 60 }}>tuổi</th>
            <th style={{ width: 44 }}>điểm</th>
            <th>vì sao</th>
            <th style={{ width: 130 }}>trạng thái</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name}>
              <td className="muted">{offset + i + 1}</td>
              <td>
                <span className="name">{r.label}</span>
                <span className="tld">.{r.tldType}</span>
                <span className="freed-date"> · free {fmtDate(r.freedAt)}</span>
              </td>
              <td className="muted">{r.ageYears}y</td>
              <td className="score">
                {r.score}
                <span className="bar" style={{ width: `${r.score / 2}px` }} />
              </td>
              <td className="why">
                <WhyButton name={r.name} score={r.score} reasons={r.reasons ?? []} />
              </td>
              <td>
                <CheckButton domain={r.name} cached={r.dnsStatus} />
              </td>
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr><td colSpan={6} className="muted" style={{ padding: 24, textAlign: 'center' }}>Không có tên miền nào khớp.</td></tr>
          ) : null}
        </tbody>
      </table>

      {totalPages > 1 ? (
        <div className="pager">
          {page > 1 ? <a className="chip" href={buildHref(sp, { page: String(page - 1) })}>← trước</a> : <span className="chip muted">← trước</span>}
          <span className="muted">trang {page} / {totalPages}</span>
          {page < totalPages ? <a className="chip" href={buildHref(sp, { page: String(page + 1) })}>sau →</a> : <span className="chip muted">sau →</span>}
        </div>
      ) : null}
    </div>
  );
}
