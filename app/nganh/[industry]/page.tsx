import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { domainsByIndustry, topIndustries } from '../../../src/db/seo-pages';
import { Brand } from '../../Brand';

/**
 * Trang list theo NGÀNH /nganh/quà tặng (programmatic SEO).
 * Từ khóa mục tiêu: "tên miền ngành X", "tên miền cho shop X" — domainer VN
 * tìm theo ngành nhiều hơn theo đuôi. ISR 1h.
 */
export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 75 ? 'hi' : s >= 55 ? 'mid' : 'lo';
}

async function load(params: Promise<{ industry: string }>) {
  const { industry: raw } = await params;
  const industry = decodeURIComponent(raw).toLowerCase().trim();
  if (!industry || industry.length > 60) return null;
  const rows = await domainsByIndustry(industry);
  return { industry, rows };
}

export async function generateMetadata({ params }: { params: Promise<{ industry: string }> }): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: 'Không tìm thấy' };
  const title = `Tên miền ngành ${data.industry} vừa giải phóng (${data.rows.length} tên, AI chấm)`;
  return {
    title,
    description: `${data.rows.length} tên miền .vn phù hợp ngành ${data.industry} vừa được VNNIC giải phóng, AI phân tích brandability + định giá.`,
    keywords: [`tên miền ${data.industry}`, `tên miền ngành ${data.industry}`, 'tên miền .vn', 'tên miền vừa giải phóng'],
    alternates: { canonical: `/nganh/${encodeURIComponent(data.industry)}` },
  };
}

export default async function IndustryPage({ params }: { params: Promise<{ industry: string }> }) {
  const data = await load(params);
  if (!data || data.rows.length === 0) notFound();
  const industries = await topIndustries();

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
        Tên miền ngành <span className="tld">{data.industry}</span> <small>({data.rows.length} tên, AI chấm điểm)</small>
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
        <h2>Ngành khác</h2>
        <div className="seo-chips">
          {industries.map((i) => (
            <Link
              key={i.industry}
              className={`pill${i.industry === data.industry ? ' on' : ''}`}
              href={`/nganh/${encodeURIComponent(i.industry)}`}
            >
              {i.industry} ({i.n})
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
