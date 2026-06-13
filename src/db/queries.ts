import { and, desc, eq, gte, ilike, inArray, lte, notInArray, or, sql } from 'drizzle-orm';
import { getDb } from './client';
import { domains, scores } from './schema';
import { CITY_TLDS } from '../core/tlds';

export interface FeedFilter {
  tld?: string[]; // ['vn','com.vn']
  minLen?: number;
  maxLen?: number;
  minScore?: number;
  maxScore?: number;
  minAge?: number; // tuổi đời tối thiểu (năm)
  maxAge?: number;
  q?: string; // keyword trong tên (1 chuỗi)
  keywords?: string[]; // khớp nếu tên chứa BẤT KỲ keyword (OR) — dùng cho watchlist
  dnsStatus?: 'taken' | 'available'; // lọc theo trạng thái đăng ký
  since?: 'today' | '7d' | '30d' | '90d' | '180d'; // khoảng thời gian free (mặc định undefined = tất cả)
  sort?: 'score' | 'newest' | 'age';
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
  aiBrandability: number | null;
  reasons: { factor: string; points: number; detail?: string }[];
  dnsStatus: string | null;
  dnsCheckedAt: Date | null;
}

/** Điều kiện lọc dùng chung cho listDomains + countDomains (DRY). */
function buildConds(f: FeedFilter) {
  const conds = [eq(domains.status, 'freed' as const)];
  conds.push(notInArray(domains.tldType, CITY_TLDS)); // bỏ đuôi theo tỉnh/thành
  conds.push(eq(scores.isAbbr, false)); // bỏ tên viết tắt / không phát âm được
  if (f.tld?.length) conds.push(inArray(domains.tldType, f.tld));
  if (f.minLen != null) conds.push(gte(domains.length, f.minLen));
  if (f.maxLen != null) conds.push(lte(domains.length, f.maxLen));
  if (f.minScore != null) conds.push(gte(scores.score, f.minScore));
  if (f.maxScore != null) conds.push(lte(scores.score, f.maxScore));
  if (f.minAge != null) conds.push(gte(domains.ageYears, f.minAge));
  if (f.maxAge != null) conds.push(lte(domains.ageYears, f.maxAge));
  if (f.q) conds.push(ilike(domains.name, `%${f.q}%`));
  if (f.keywords?.length) {
    // bỏ keyword quá ngắn (<3) — substring 1-2 ký tự (vd "y") khớp tràn lan, vô nghĩa
    const ks = f.keywords.map((k) => k.trim()).filter((k) => k.length >= 3);
    if (ks.length) {
      const cond = or(...ks.map((k) => ilike(domains.name, `%${k}%`)));
      if (cond) conds.push(cond);
    }
  }
  if (f.dnsStatus) conds.push(eq(domains.dnsStatus, f.dnsStatus));
  // Khoảng thời gian free theo GIỜ VIỆT NAM (Asia/Ho_Chi_Minh).
  if (f.since === 'today') {
    conds.push(
      sql`${domains.freedAt} >= date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'`,
    );
  } else if (f.since === '7d') {
    conds.push(sql`${domains.freedAt} >= now() - interval '7 days'`);
  } else if (f.since === '30d') {
    conds.push(sql`${domains.freedAt} >= now() - interval '30 days'`);
  } else if (f.since === '90d') {
    conds.push(sql`${domains.freedAt} >= now() - interval '90 days'`);
  } else if (f.since === '180d') {
    conds.push(sql`${domains.freedAt} >= now() - interval '180 days'`);
  }
  return conds;
}

/** Có đang lọc/tìm kiếm gì không (để quyết định cách xếp hạng). */
function hasFilter(f: FeedFilter): boolean {
  return !!(
    f.tld?.length || f.keywords?.length || f.q ||
    f.minLen != null || f.maxLen != null || f.minScore != null || f.maxScore != null ||
    f.minAge != null || f.maxAge != null || f.dnsStatus || f.since
  );
}

/** Danh sách domain đã chấm điểm cho feed, áp filter + sort + phân trang. */
export async function listDomains(f: FeedFilter): Promise<FeedRow[]> {
  const db = getDb();
  // sort 'score' (mặc định): KHÔNG lọc → ưu tiên domain đã phân tích AI; CÓ lọc → xếp theo
  // độ khớp/chất lượng (coalesce ai/heuristic) để kết quả search đúng ý, không bị đẩy AI lên đầu.
  // KHÔNG lọc: khớp đúng index partial `scores_feed_rank_idx`
  // (ai_brandability desc nulls last, score desc) → index scan + nested loop, ~3ms thay vì
  // full sort 15k dòng. `desc nulls last` ≡ cũ "(is not null) desc, ai_brandability desc"
  // (nulls last đã tách null xuống cuối), nhưng phải emit đúng để planner dùng index.
  const scoreOrder = hasFilter(f)
    ? [desc(sql`coalesce(${scores.aiBrandability}, ${scores.score})`), desc(scores.score)]
    : [sql`${scores.aiBrandability} desc nulls last`, desc(scores.score)];
  const orderBy =
    f.sort === 'newest'
      ? [desc(domains.freedAt)]
      : f.sort === 'age'
        ? [desc(domains.ageYears), desc(scores.score)]
        : scoreOrder;

  const rows = await db
    .select({
      name: domains.name,
      label: domains.label,
      tldType: domains.tldType,
      length: domains.length,
      ageYears: domains.ageYears,
      freedAt: domains.freedAt,
      score: scores.score,
      aiBrandability: scores.aiBrandability,
      reasons: scores.reasons,
      dnsStatus: domains.dnsStatus,
      dnsCheckedAt: domains.dnsCheckedAt,
    })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...buildConds(f)))
    .orderBy(...orderBy)
    .limit(f.limit ?? 50)
    .offset(f.offset ?? 0);

  return rows as FeedRow[];
}

/** Lấy các domain theo danh sách tên (cho list Yêu thích). Giữ thứ tự `names`. */
export async function listByNames(names: string[]): Promise<FeedRow[]> {
  if (!names.length) return [];
  const db = getDb();
  const rows = await db
    .select({
      name: domains.name,
      label: domains.label,
      tldType: domains.tldType,
      length: domains.length,
      ageYears: domains.ageYears,
      freedAt: domains.freedAt,
      score: scores.score,
      aiBrandability: scores.aiBrandability,
      reasons: scores.reasons,
      dnsStatus: domains.dnsStatus,
      dnsCheckedAt: domains.dnsCheckedAt,
    })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(inArray(domains.name, names));
  const order = new Map(names.map((n, i) => [n, i]));
  return (rows as FeedRow[]).sort((a, b) => (order.get(a.name) ?? 0) - (order.get(b.name) ?? 0));
}

/** Tổng số domain khớp filter (cho số đếm + phân trang). */
export async function countDomains(f: FeedFilter): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(and(...buildConds(f)));
  return rows[0]?.n ?? 0;
}

/** Các đuôi (TLD) có trong DB + số lượng — cho UI filter. */
export async function tldFacets(): Promise<{ tld: string; n: number }[]> {
  const db = getDb();
  const rows = await db
    .select({ tld: domains.tldType, n: sql<number>`count(*)::int` })
    .from(domains)
    .where(and(eq(domains.status, 'freed' as const), notInArray(domains.tldType, CITY_TLDS)))
    .groupBy(domains.tldType)
    .orderBy(desc(sql`count(*)`));
  return rows;
}
