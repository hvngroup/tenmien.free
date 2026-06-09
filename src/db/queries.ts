import { and, desc, eq, gte, ilike, inArray, lte, sql } from 'drizzle-orm';
import { getDb } from './client';
import { domains, scores } from './schema';

export interface FeedFilter {
  tld?: string[]; // ['vn','com.vn']
  minLen?: number;
  maxLen?: number;
  minScore?: number;
  q?: string; // keyword trong tên
  sort?: 'score' | 'newest';
  limit?: number;
  offset?: number;
}

export interface FeedRow {
  name: string;
  label: string;
  tldType: string;
  length: number;
  ageYears: number;
  freedAt: Date | null;
  score: number;
  reasons: { factor: string; points: number; detail?: string }[];
  dnsStatus: string | null;
  dnsCheckedAt: Date | null;
}

/** Danh sách domain đã chấm điểm cho feed, áp filter + sort. */
export async function listDomains(f: FeedFilter): Promise<FeedRow[]> {
  const db = getDb();
  const conds = [eq(domains.status, 'freed' as const)];
  if (f.tld?.length) conds.push(inArray(domains.tldType, f.tld));
  if (f.minLen != null) conds.push(gte(domains.length, f.minLen));
  if (f.maxLen != null) conds.push(lte(domains.length, f.maxLen));
  if (f.minScore != null) conds.push(gte(scores.score, f.minScore));
  if (f.q) conds.push(ilike(domains.name, `%${f.q}%`));

  const rows = await db
    .select({
      name: domains.name,
      label: domains.label,
      tldType: domains.tldType,
      length: domains.length,
      ageYears: domains.ageYears,
      freedAt: domains.freedAt,
      score: scores.score,
      reasons: scores.reasons,
      dnsStatus: domains.dnsStatus,
      dnsCheckedAt: domains.dnsCheckedAt,
    })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...conds))
    .orderBy(f.sort === 'newest' ? desc(domains.freedAt) : desc(scores.score))
    .limit(f.limit ?? 50)
    .offset(f.offset ?? 0);

  return rows as FeedRow[];
}

/** Các đuôi (TLD) có trong DB + số lượng — cho UI filter. */
export async function tldFacets(): Promise<{ tld: string; n: number }[]> {
  const db = getDb();
  const rows = await db
    .select({ tld: domains.tldType, n: sql<number>`count(*)::int` })
    .from(domains)
    .where(eq(domains.status, 'freed' as const))
    .groupBy(domains.tldType)
    .orderBy(desc(sql`count(*)`));
  return rows;
}
