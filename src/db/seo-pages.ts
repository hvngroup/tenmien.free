import { and, desc, eq, notInArray, sql } from 'drizzle-orm';
import { getDb } from './client';
import { domains, scores } from './schema';
import { CITY_TLDS } from '../core/tlds';

/**
 * Query cho các trang SEO dạng list (TODOS P2):
 *   /ngay/[date]  — domain giải phóng đúng ngày đó (giờ VN)
 *   /duoi/[tld]   — top domain theo đuôi
 *   sitemap.xml   — toàn bộ tên feed-visible + 30 ngày gần nhất
 * Cùng bộ lọc với feed (freed, không viết tắt, bỏ đuôi tỉnh) để nội dung nhất quán.
 */

const baseConds = [
  eq(domains.status, 'freed' as const),
  eq(scores.isAbbr, false),
  notInArray(domains.tldType, CITY_TLDS),
];

const cols = {
  name: domains.name,
  label: domains.label,
  tldType: domains.tldType,
  ageYears: domains.ageYears,
  freedAt: domains.freedAt,
  score: scores.score,
  aiBrandability: scores.aiBrandability,
};

export type SeoRow = {
  name: string;
  label: string;
  tldType: string;
  ageYears: number;
  freedAt: Date | null;
  score: number;
  aiBrandability: number | null;
};

/** Domain freed đúng ngày `date` (YYYY-MM-DD, theo giờ VN), điểm cao trước. */
export async function domainsByDate(date: string, limit = 500): Promise<SeoRow[]> {
  const db = getDb();
  return db
    .select(cols)
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(
      and(...baseConds, sql`(${domains.freedAt} at time zone 'Asia/Ho_Chi_Minh')::date = ${date}::date`),
    )
    .orderBy(desc(sql`coalesce(${scores.aiBrandability}, ${scores.score})`))
    .limit(limit);
}

/** Top domain theo đuôi, điểm cao trước. */
export async function domainsByTld(tld: string, limit = 300): Promise<SeoRow[]> {
  const db = getDb();
  return db
    .select(cols)
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...baseConds, eq(domains.tldType, tld)))
    .orderBy(desc(sql`coalesce(${scores.aiBrandability}, ${scores.score})`))
    .limit(limit);
}

/** Mọi tên feed-visible (cho sitemap) — chỉ name + freedAt, nhẹ. */
export async function allVisibleNames(): Promise<{ name: string; freedAt: Date | null }[]> {
  const db = getDb();
  return db
    .select({ name: domains.name, freedAt: domains.freedAt })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...baseConds));
}

/** 30 ngày gần nhất có domain freed (cho sitemap + trang ngày). */
export async function recentFreedDates(): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({
      d: sql<string>`to_char((${domains.freedAt} at time zone 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD')`,
    })
    .from(domains)
    .where(and(eq(domains.status, 'freed' as const), sql`${domains.freedAt} >= now() - interval '30 days'`))
    .groupBy(sql`1`)
    .orderBy(desc(sql`1`));
  return rows.map((r) => r.d);
}

/** Domain theo NGÀNH (industries của phân tích AI chứa đúng chuỗi), điểm cao trước. */
export async function domainsByIndustry(industry: string, limit = 200): Promise<SeoRow[]> {
  const db = getDb();
  const { domainAnalysis } = await import('./schema');
  return db
    .select(cols)
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .innerJoin(domainAnalysis, eq(domainAnalysis.name, domains.name))
    .where(and(...baseConds, sql`${domainAnalysis.industries} ? ${industry}`))
    .orderBy(desc(sql`coalesce(${scores.aiBrandability}, ${scores.score})`))
    .limit(limit);
}

/** Top ngành phổ biến (≥ minCount domain) — cho trang ngành + sitemap. */
export async function topIndustries(minCount = 10, limit = 60): Promise<{ industry: string; n: number }[]> {
  const db = getDb();
  const { domainAnalysis } = await import('./schema');
  const rows = await db
    .select({
      industry: sql<string>`jsonb_array_elements_text(${domainAnalysis.industries})`,
      n: sql<number>`count(*)::int`,
    })
    .from(domainAnalysis)
    .groupBy(sql`1`)
    .having(sql`count(*) >= ${minCount}`)
    .orderBy(desc(sql`count(*)`))
    .limit(limit);
  return rows;
}

/** Các đuôi đang có trong feed (cho sitemap + trang đuôi). */
export async function visibleTlds(): Promise<string[]> {
  const db = getDb();
  const rows = await db
    .select({ tld: domains.tldType })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...baseConds))
    .groupBy(domains.tldType)
    .orderBy(desc(sql`count(*)`));
  return rows.map((r) => r.tld);
}
