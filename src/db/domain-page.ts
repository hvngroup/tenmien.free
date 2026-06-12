import { and, desc, eq, ne, notInArray, sql } from 'drizzle-orm';
import { getDb } from './client';
import { domainAnalysis, domains, scores } from './schema';
import { getAnalysis, type CachedAnalysis } from './analysis';
import { CITY_TLDS } from '../core/tlds';

/**
 * Data cho trang SEO /d/[name] (programmatic SEO — TODOS P2).
 *
 *   /d/tinbongda.vn ──▶ getDomainPage ──┬─▶ domains ⋈ scores  (1 query)
 *                                       └─▶ domain_analysis    (cache AI, có thể null)
 *   "domain liên quan" = cùng label đuôi khác (freed) + .vn điểm sát kề
 *   → internal links cho crawler đi khắp 15k trang.
 */

export interface DomainPageData {
  name: string;
  label: string;
  tldType: string;
  length: number;
  ageYears: number;
  freedAt: Date | null;
  status: string;
  dnsStatus: string | null;
  dnsCheckedAt: Date | null;
  score: number;
  aiBrandability: number | null;
  reasons: { factor: string; points: number; detail?: string }[];
  analysis: CachedAnalysis | null;
}

export async function getDomainPage(name: string): Promise<DomainPageData | null> {
  const db = getDb();
  const rows = await db
    .select({
      name: domains.name,
      label: domains.label,
      tldType: domains.tldType,
      length: domains.length,
      ageYears: domains.ageYears,
      freedAt: domains.freedAt,
      status: domains.status,
      dnsStatus: domains.dnsStatus,
      dnsCheckedAt: domains.dnsCheckedAt,
      score: scores.score,
      aiBrandability: scores.aiBrandability,
      reasons: scores.reasons,
    })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(eq(domains.name, name))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  const analysis = await getAnalysis(name);
  return { ...r, reasons: (r.reasons ?? []) as DomainPageData['reasons'], analysis };
}

export interface RelatedDomain {
  name: string;
  label: string;
  tldType: string;
  score: number;
  aiBrandability: number | null;
}

/**
 * Domain liên quan cho internal linking — PHẢI khác nhau theo từng domain
 * (trước đây "top theo điểm của đuôi" → trang nào cũng cùng 1 list, vô dụng cho SEO):
 *   1. cùng label đuôi khác (tinbongda.vn ↔ tinbongda.com.vn)
 *   2. CÙNG NGÀNH (industries của phân tích AI giao nhau) — anchor tự nhiên nhất
 *   3. điểm sát kề (dải ±10, xếp theo ĐỘ GẦN điểm chứ không phải top desc)
 */
export async function relatedDomains(
  d: DomainPageData,
  limit = 8,
): Promise<{ sameIndustry: RelatedDomain[]; others: RelatedDomain[] }> {
  const db = getDb();
  const cols = {
    name: domains.name,
    label: domains.label,
    tldType: domains.tldType,
    score: scores.score,
    aiBrandability: scores.aiBrandability,
  };
  const base = [
    eq(domains.status, 'freed' as const),
    eq(scores.isAbbr, false),
    notInArray(domains.tldType, CITY_TLDS),
    ne(domains.name, d.name),
  ];
  const shown = d.aiBrandability ?? d.score;
  const industries = d.analysis?.industries?.slice(0, 3) ?? [];

  const [sameLabel, sameIndustryRaw, similar] = await Promise.all([
    // 1. cùng label, đuôi khác
    db
      .select(cols)
      .from(domains)
      .innerJoin(scores, eq(scores.name, domains.name))
      .where(and(...base, eq(domains.label, d.label)))
      .limit(4),
    // 2. cùng ngành (jsonb ?| — domain đã có phân tích AI chung ít nhất 1 ngành)
    industries.length
      ? db
          .select(cols)
          .from(domains)
          .innerJoin(scores, eq(scores.name, domains.name))
          .innerJoin(domainAnalysis, eq(domainAnalysis.name, domains.name))
          .where(
            and(
              ...base,
              sql`${domainAnalysis.industries} ?| array[${sql.join(industries.map((i) => sql`${i}`), sql`, `)}]`,
            ),
          )
          .orderBy(desc(scores.aiBrandability))
          .limit(limit)
      : Promise.resolve([] as RelatedDomain[]),
    // 3. dải điểm ±10, xếp theo độ gần điểm → mỗi domain một list khác nhau
    db
      .select(cols)
      .from(domains)
      .innerJoin(scores, eq(scores.name, domains.name))
      .where(
        and(
          ...base,
          eq(domains.tldType, d.tldType),
          sql`coalesce(${scores.aiBrandability}, ${scores.score}) between ${shown - 10} and ${shown + 10}`,
        ),
      )
      .orderBy(sql`abs(coalesce(${scores.aiBrandability}, ${scores.score}) - ${shown})`, domains.name)
      .limit(limit),
  ]);

  const seen = new Set([d.name]);
  const dedup = (rows: RelatedDomain[], cap: number) => {
    const out: RelatedDomain[] = [];
    for (const r of rows) {
      if (seen.has(r.name)) continue;
      seen.add(r.name);
      out.push(r);
      if (out.length >= cap) break;
    }
    return out;
  };
  const sameIndustry = dedup(sameIndustryRaw, limit);
  const others = dedup([...sameLabel, ...similar], limit);
  return { sameIndustry, others };
}
