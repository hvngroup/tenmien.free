import { listDomains, tldFacets, type FeedFilter } from '../src/db/queries';

export const dynamic = 'force-dynamic'; // luôn đọc DB mới

type SP = Record<string, string | string[] | undefined>;

function str(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function parseFilter(sp: SP): FeedFilter {
  const tld = str(sp.tld);
  const num = (v: string | undefined) => (v && v !== '' ? Number(v) : undefined);
  return {
    tld: tld ? tld.split(',').filter(Boolean) : undefined,
    minLen: num(str(sp.minLen)),
    maxLen: num(str(sp.maxLen)),
    minScore: num(str(sp.minScore)),
    q: str(sp.q) || undefined,
    sort: str(sp.sort) === 'newest' ? 'newest' : 'score',
    limit: 100,
  };
}

/** Build href toggling một tld trong filter hiện tại (shareable URL). */
function toggleTldHref(sp: SP, f: FeedFilter, tld: string): string {
  const cur = new Set(f.tld ?? []);
  if (cur.has(tld)) cur.delete(tld);
  else cur.add(tld);
  const params = new URLSearchParams();
  if (cur.size) params.set('tld', [...cur].join(','));
  for (const k of ['minLen', 'maxLen', 'minScore', 'q', 'sort'] as const) {
    const v = str(sp[k]);
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f = parseFilter(sp);
  const [rows, facets] = await Promise.all([listDomains(f), tldFacets()]);
  const active = new Set(f.tld ?? []);

  return (
    <div className="wrap">
      <header className="top">
        <h1>VNDrop</h1>
        <p>Tên miền .vn vừa được giải phóng từ VNNIC, đã chấm điểm. Lọc theo đuôi & độ dài.</p>
      </header>

      <form className="filters" method="get">
        <div className="grp">
          {facets.slice(0, 8).map((fc) => (
            <a
              key={fc.tld}
              className={`chip${active.has(fc.tld) ? ' on' : ''}`}
              href={toggleTldHref(sp, f, fc.tld)}
            >
              .{fc.tld} <span className="muted">{fc.n}</span>
            </a>
          ))}
        </div>
        {f.tld?.length ? <input type="hidden" name="tld" value={f.tld.join(',')} /> : null}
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
            <option value="newest">mới nhất</option>
          </select>
        </div>
        <button className="go" type="submit">Lọc</button>
      </form>

      <div className="count">{rows.length} tên miền {f.sort === 'newest' ? '(mới nhất)' : '(điểm cao nhất)'}</div>

      <table>
        <thead>
          <tr>
            <th style={{ width: 44 }}>điểm</th>
            <th>tên miền</th>
            <th style={{ width: 60 }}>tuổi</th>
            <th>vì sao</th>
            <th style={{ width: 80 }}></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const why = (r.reasons ?? [])
              .filter((x) => x.points > 0)
              .map((x) => `${x.factor}+${x.points}`)
              .join(' ');
            return (
              <tr key={r.name}>
                <td className="score">
                  {r.score}
                  <span className="bar" style={{ width: `${r.score / 2}px` }} />
                </td>
                <td>
                  <span className="name">{r.label}</span>
                  <span className="tld">.{r.tldType}</span>
                </td>
                <td className="muted">{r.ageYears}y</td>
                <td className="why">{why}</td>
                <td>
                  {/* Assisted-register (deep-link). Phase 0 sẽ chốt URL ?domain= chính xác. */}
                  <a
                    className="chip"
                    href={`https://tenmien.vn/danh-sach-ten-mien-tu-do`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Đăng ký ↗
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
