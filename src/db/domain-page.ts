import { and, desc, eq, gte, ne, notInArray, sql } from 'drizzle-orm';
import { getDb } from './client';
import { domains, scores } from './schema';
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

/** Domain liên quan cho internal linking: cùng label đuôi khác + điểm sát kề cùng đuôi. */
export async function relatedDomains(d: DomainPageData, limit = 8): Promise<RelatedDomain[]> {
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
  // 1. cùng label, đuôi khác (vd tinbongda.vn ↔ tinbongda.com.vn)
  const sameLabel = await db
    .select(cols)
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...base, eq(domains.label, d.label)))
    .limit(4);
  // 2. điểm sát kề cùng đuôi (gợi ý "xem thêm" tự nhiên)
  const shown = d.aiBrandability ?? d.score;
  const similar = await db
    .select(cols)
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(
      and(
        ...base,
        eq(domains.tldType, d.tldType),
        gte(sql`coalesce(${scores.aiBrandability}, ${scores.score})`, shown - 8),
      ),
    )
    .orderBy(desc(sql`coalesce(${scores.aiBrandability}, ${scores.score})`))
    .limit(limit);
  const seen = new Set([d.name]);
  const out: RelatedDomain[] = [];
  for (const r of [...sameLabel, ...similar]) {
    if (seen.has(r.name)) continue;
    seen.add(r.name);
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}
