import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDomainPage, relatedDomains } from '../../../src/db/domain-page';
import { Brand } from '../../Brand';
import { CheckButton } from '../../CheckButton';
import { WhoisModal } from '../../WhoisModal';
import { ShareButton } from './ShareButton';

/**
 * Trang SEO per-domain (programmatic SEO — TODOS P2).
 * ISR 1h: render tĩnh on-demand, không build 15k trang lúc deploy.
 * Crawler vào từ sitemap → trang này → related links → đi khắp catalog.
 */
export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() {
  return []; // on-demand ISR
}

function fmtDate(d: Date | null): string {
  if (!d) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function tier(s: number): 'hi' | 'mid' | 'lo' {
  return s >= 75 ? 'hi' : s >= 55 ? 'mid' : 'lo';
}

async function load(params: Promise<{ name: string }>) {
  const { name: raw } = await params;
  const name = decodeURIComponent(raw).toLowerCase().trim();
  if (!/^[a-z0-9][a-z0-9.-]{1,80}\.vn$/.test(name)) return null;
  return getDomainPage(name);
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const d = await load(params);
  if (!d) return { title: 'Không tìm thấy tên miền' };
  const shown = d.aiBrandability ?? d.score;
  const stat = d.dnsStatus === 'taken' ? 'đã được đăng ký lại' : 'đang còn trống';
  const title = `${d.name} — tên miền vừa giải phóng, điểm ${shown}/100`;
  const description =
    d.analysis?.meaning?.slice(0, 155) ??
    `${d.name} vừa được VNNIC giải phóng ngày ${fmtDate(d.freedAt)}, ${d.ageYears} năm tuổi, hiện ${stat}. Điểm brandability ${shown}/100.`;
  return {
    title,
    description,
    alternates: { canonical: `/d/${encodeURIComponent(d.name)}` },
    openGraph: {
      title,
      description,
      images: [`/d/${encodeURIComponent(d.name)}/og`],
    },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function DomainPage({ params }: { params: Promise<{ name: string }> }) {
  const d = await load(params);
  if (!d) notFound();
  const related = await relatedDomains(d);
  const shown = d.aiBrandability ?? d.score;
  const a = d.analysis;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: d.name,
    description: a?.meaning ?? `Tên miền ${d.name} vừa được giải phóng từ VNNIC.`,
    category: 'Domain name',
    ...(d.dnsStatus !== 'taken'
      ? {
          offers: {
            '@type': 'Offer',
            availability: 'https://schema.org/InStock',
            priceCurrency: 'VND',
            price: d.tldType === 'vn' ? 480000 : 350000,
            description: 'Phí đăng ký tham khảo năm đầu (đăng ký tại nhà đăng ký .vn bất kỳ)',
          },
        }
      : {}),
  };

  return (
    <div className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="head">
        <div>
          <Brand />
          <div className="sub">
            <Link href="/">← Danh sách tên miền vừa giải phóng</Link>
          </div>
        </div>
      </div>

      <article className="dpage">
        <header className="dpage-hero">
          <h1>
            {d.label}
            <span className="tld">.{d.tldType}</span>
          </h1>
          <div className="dpage-stats">
            <span className={`score-chip t-${tier(shown)}`}>
              {shown}/100{d.aiBrandability != null ? ' ✦' : ''}
            </span>
            <CheckButton domain={d.name} cached={d.dnsStatus} />
            {d.dnsStatus === 'taken' ? <WhoisModal domain={d.name} /> : null}
            <ShareButton name={d.name} />
          </div>
        </header>

        <section className="dpage-facts">
          <dl>
            <div><dt>Giải phóng</dt><dd>{fmtDate(d.freedAt)}</dd></div>
            <div><dt>Tuổi đời</dt><dd>{d.ageYears} năm</dd></div>
            <div><dt>Độ dài</dt><dd>{d.length} ký tự</dd></div>
            <div><dt>Đuôi</dt><dd>.{d.tldType}</dd></div>
            <div><dt>Trạng thái</dt><dd>{d.dnsStatus === 'taken' ? 'Đã đăng ký lại' : 'Còn trống (theo DNS)'}</dd></div>
          </dl>
        </section>

        {a ? (
          <section className="dpage-ai">
            <h2>✦ Phân tích AI</h2>
            <p className="dpage-meaning">{a.meaning}</p>
            <dl>
              <div><dt>Brandability</dt><dd>{a.brandability}/100</dd></div>
              {a.industries.length ? (
                <div><dt>Ngành phù hợp</dt><dd>{a.industries.join(', ')}</dd></div>
              ) : null}
              <div><dt>Ước tính giá trị</dt><dd>{a.valueEstimate}</dd></div>
            </dl>
            <p className="dpage-verdict">
              <b>{a.worthBuying ? '👍 Đáng cân nhắc:' : '🤔 Kết luận:'}</b> {a.verdict}
            </p>
          </section>
        ) : (
          <section className="dpage-ai">
            <h2>Điểm heuristic</h2>
            <ul className="dpage-reasons">
              {d.reasons.map((r, i) => (
                <li key={i}>
                  {r.factor}: +{r.points}
                  {r.detail ? <span className="muted"> ({r.detail})</span> : null}
                </li>
              ))}
            </ul>
          </section>
        )}

        {related.length ? (
          <section className="dpage-related">
            <h2>Tên miền liên quan</h2>
            <ul>
              {related.map((r) => (
                <li key={r.name}>
                  <Link href={`/d/${encodeURIComponent(r.name)}`}>
                    {r.label}
                    <span className="tld">.{r.tldType}</span>
                  </Link>
                  <span className={`score-chip t-${tier(r.aiBrandability ?? r.score)}`}>{r.aiBrandability ?? r.score}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="dpage-cta">
          <Link className="btn" href={`/check?q=${encodeURIComponent(d.label)}`}>
            ⌕ Kiểm tra mọi đuôi .vn cho “{d.label}”
          </Link>
          <Link className="btn ghost" href="/?since=today">
            Xem tên miền giải phóng hôm nay
          </Link>
        </section>
      </article>
    </div>
  );
}
