import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDomainPage, relatedDomains } from '../../../src/db/domain-page';
import { Brand } from '../../Brand';
import { CheckButton } from '../../CheckButton';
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
  const inds = d.analysis?.industries ?? [];
  // ngành trong title + description = từ khóa SEO chính ("tên miền ngành quà tặng")
  const title = inds.length
    ? `${d.name} — tên miền ngành ${inds[0]}, điểm ${shown}/100, ${stat}`
    : `${d.name} — tên miền vừa giải phóng, điểm ${shown}/100`;
  const description = inds.length
    ? `${d.name} ${stat} — tên miền phù hợp ngành ${inds.join(', ')}. ${d.analysis?.meaning ?? ''}`.slice(0, 158)
    : (d.analysis?.meaning?.slice(0, 158) ??
      `${d.name} vừa được VNNIC giải phóng ngày ${fmtDate(d.freedAt)}, ${d.ageYears} năm tuổi, hiện ${stat}. Điểm brandability ${shown}/100.`);
  return {
    title,
    description,
    keywords: [d.name, 'tên miền .vn', 'tên miền vừa giải phóng', 'mua tên miền', ...inds.map((i) => `tên miền ${i}`)],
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
  const { sameIndustry, others } = await relatedDomains(d);
  const shown = d.aiBrandability ?? d.score;
  const a = d.analysis;
  const inds = a?.industries ?? [];
  const free = d.dnsStatus !== 'taken';

  // 3 khối schema.org: Product/Offer + BreadcrumbList + FAQPage (rich results)
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: d.name,
      description: a?.meaning ?? `Tên miền ${d.name} vừa được giải phóng từ VNNIC.`,
      category: 'Domain name',
      ...(inds.length ? { keywords: inds.join(', ') } : {}),
      ...(free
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
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Tên miền vừa giải phóng', item: 'https://www.tenmien.free/' },
        { '@type': 'ListItem', position: 2, name: `.${d.tldType}`, item: `https://www.tenmien.free/duoi/${d.tldType}` },
        { '@type': 'ListItem', position: 3, name: d.name },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `${d.name} còn trống không?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: free
              ? `Theo DNS check gần nhất, ${d.name} đang còn trống và có thể đăng ký tại nhà đăng ký .vn bất kỳ.`
              : `${d.name} đã được đăng ký lại sau khi giải phóng.`,
          },
        },
        {
          '@type': 'Question',
          name: `${d.name} có đáng mua không?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: a?.verdict ?? `Điểm brandability ${shown}/100, ${d.ageYears} năm tuổi, giải phóng ${fmtDate(d.freedAt)}.`,
          },
        },
        ...(inds.length
          ? [
              {
                '@type': 'Question',
                name: `${d.name} hợp ngành nào?`,
                acceptedAnswer: { '@type': 'Answer', text: `Tên miền phù hợp ngành ${inds.join(', ')}.` },
              },
            ]
          : []),
      ],
    },
  ];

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
            {/* CheckButton tự kèm whois khi taken — không render WhoisModal riêng (tránh 2 nút) */}
            <CheckButton domain={d.name} cached={d.dnsStatus} />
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
                <div>
                  <dt>Ngành phù hợp</dt>
                  <dd>
                    {a.industries.map((ind, i) => (
                      <span key={ind}>
                        {i > 0 ? ', ' : ''}
                        <Link className="ind-link" href={`/nganh/${encodeURIComponent(ind)}`}>{ind}</Link>
                      </span>
                    ))}
                  </dd>
                </div>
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

        {sameIndustry.length ? (
          <section className="dpage-related">
            <h2>Tên miền cùng ngành {inds.slice(0, 2).join(', ')}</h2>
            <ul>
              {sameIndustry.map((r) => (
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

        {others.length ? (
          <section className="dpage-related">
            <h2>Tên miền điểm tương đương</h2>
            <ul>
              {others.map((r) => (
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
          <Link className="btn" href={`/check?d=${encodeURIComponent(d.label)}`}>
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
