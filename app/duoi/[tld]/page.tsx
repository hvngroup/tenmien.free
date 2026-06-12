import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { domainsByTld, visibleTlds } from '../../../src/db/seo-pages';
import { Brand } from '../../Brand';

/** Trang list theo đuôi /duoi/com.vn (programmatic SEO). ISR 1h. */
export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 75 ? 'hi' : s >= 55 ? 'mid' : 'lo';
}
function fmtDate(d: Date | null): string {
  if (!d) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

async function load(params: Promise<{ tld: string }>) {
  const { tld: raw } = await params;
  const tld = decodeURIComponent(raw).toLowerCase();
  if (!/^[a-z][a-z.]{0,20}vn$/.test(tld)) return null;
  const rows = await domainsByTld(tld);
  return { tld, rows };
}

export async function generateMetadata({ params }: { params: Promise<{ tld: string }> }): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: 'Không tìm thấy' };
  const title = `Tên miền .${data.tld} vừa giải phóng — top ${data.rows.length} theo điểm`;
  return {
    title,
    description: `Top tên miền .${data.tld} vừa được VNNIC giải phóng trong 30 ngày, xếp theo điểm brandability.`,
    alternates: { canonical: `/duoi/${data.tld}` },
  };
}

export default async function TldPage({ params }: { params: Promise<{ tld: string }> }) {
  const data = await load(params);
  if (!data || data.rows.length === 0) notFound();
  const tlds = await visibleTlds();

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <Brand />
          <div className="sub">
            <Link href="/">← Danh sách đầy đủ</Link>
          </div>
        </div>
      </div>

      <h1 className="seo-h1">
        Tên miền <span className="tld">.{data.tld}</span> vừa giải phóng <small>(top {data.rows.length})</small>
      </h1>

      <ul className="seo-list">
        {data.rows.map((r) => (
          <li key={r.name}>
            <Link href={`/d/${encodeURIComponent(r.name)}`}>
              {r.label}
              <span className="tld">.{r.tldType}</span>
            </Link>
            <span className="muted">free {fmtDate(r.freedAt)} · {r.ageYears} năm</span>
            <span className={`score-chip t-${tier(r.aiBrandability ?? r.score)}`}>{r.aiBrandability ?? r.score}</span>
          </li>
        ))}
      </ul>

      <nav className="seo-nav">
        <h2>Đuôi khác</h2>
        <div className="seo-chips">
          {tlds.map((t) => (
            <Link key={t} className={`pill${t === data.tld ? ' on' : ''}`} href={`/duoi/${t}`}>
              .{t}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
