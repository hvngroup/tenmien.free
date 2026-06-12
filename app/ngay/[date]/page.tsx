import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { domainsByDate, recentFreedDates } from '../../../src/db/seo-pages';
import { Brand } from '../../Brand';

/** Trang list theo ngày /ngay/2026-06-12 (programmatic SEO). ISR 1h. */
export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 75 ? 'hi' : s >= 55 ? 'mid' : 'lo';
}
function viDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

async function load(params: Promise<{ date: string }>) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const rows = await domainsByDate(date);
  return { date, rows };
}

export async function generateMetadata({ params }: { params: Promise<{ date: string }> }): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: 'Không tìm thấy' };
  const title = `Tên miền .vn giải phóng ngày ${viDate(data.date)} (${data.rows.length} tên)`;
  return {
    title,
    description: `Danh sách ${data.rows.length} tên miền .vn được VNNIC giải phóng ngày ${viDate(data.date)}, chấm điểm brandability tự động.`,
    alternates: { canonical: `/ngay/${data.date}` },
  };
}

export default async function DatePage({ params }: { params: Promise<{ date: string }> }) {
  const data = await load(params);
  if (!data || data.rows.length === 0) notFound();
  const dates = await recentFreedDates();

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
        Tên miền giải phóng ngày {viDate(data.date)} <small>({data.rows.length} tên)</small>
      </h1>

      <ul className="seo-list">
        {data.rows.map((r) => (
          <li key={r.name}>
            <Link href={`/d/${encodeURIComponent(r.name)}`}>
              {r.label}
              <span className="tld">.{r.tldType}</span>
            </Link>
            <span className="muted">{r.ageYears} năm tuổi</span>
            <span className={`score-chip t-${tier(r.aiBrandability ?? r.score)}`}>{r.aiBrandability ?? r.score}</span>
          </li>
        ))}
      </ul>

      <nav className="seo-nav">
        <h2>Ngày khác</h2>
        <div className="seo-chips">
          {dates.map((d) => (
            <Link key={d} className={`pill${d === data.date ? ' on' : ''}`} href={`/ngay/${d}`}>
              {viDate(d)}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
