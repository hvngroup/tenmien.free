import type { FeedFilter, FeedRow } from '../src/db/queries';

export type SP = Record<string, string | string[] | undefined>;
export const str = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/**
 * Parse query string → FeedFilter (dùng chung feed + watchlist chi tiết).
 * dnsStatus MẶC ĐỊNH 'available' (trừ ?dns=all xem tất cả, ?dns=taken đã đăng ký).
 */
export function parseFilter(sp: SP): FeedFilter {
  const tld = str(sp.tld);
  const num = (v: string | undefined) => (v && v !== '' ? Number(v) : undefined);
  const sortRaw = str(sp.sort);
  const dnsRaw = str(sp.dns);
  const sinceRaw = str(sp.since);
  const kw = str(sp.kw);
  return {
    tld: tld ? tld.split(',').filter(Boolean) : undefined,
    minLen: num(str(sp.minLen)),
    maxLen: num(str(sp.maxLen)),
    minScore: num(str(sp.minScore)),
    maxScore: num(str(sp.maxScore)),
    minAge: num(str(sp.minAge)),
    maxAge: num(str(sp.maxAge)),
    keywords: kw ? kw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    q: str(sp.q) || undefined,
    dnsStatus: dnsRaw === 'taken' ? 'taken' : dnsRaw === 'all' ? undefined : 'available',
    // MẶC ĐỊNH = 3 tháng (90d). ?since=all → bỏ lọc thời gian (tất cả lịch sử).
    since:
      sinceRaw === 'today' || sinceRaw === '7d' || sinceRaw === '30d' || sinceRaw === '180d'
        ? sinceRaw
        : sinceRaw === 'all'
          ? undefined
          : '90d',
    sort: sortRaw === 'newest' || sortRaw === 'age' ? sortRaw : 'score',
  };
}

export function sinceLabel(since: FeedFilter['since']): string {
  return since === 'today' ? 'hôm nay'
    : since === '7d' ? '7 ngày qua'
    : since === '30d' ? '30 ngày qua'
    : since === '90d' ? '3 tháng qua'
    : since === '180d' ? '6 tháng qua'
    : 'tất cả';
}

/** Có lọc/tìm gì ngoài mặc định không (để hiện followbar / phân nhánh xếp hạng). */
export function hasActiveFilter(sp: SP, f: FeedFilter): boolean {
  return !!(
    f.tld?.length || f.keywords?.length || f.q || str(sp.dns) || str(sp.since) ||
    f.minLen != null || f.maxLen != null || f.minScore != null || f.maxScore != null ||
    f.minAge != null || f.maxAge != null
  );
}

/**
 * Watchlist chi tiết: gộp filter ĐÃ LƯU của watchlist (base) + filter từ thanh công cụ
 * (chỉ override field người dùng chủ động đặt). dnsStatus của toolbar luôn áp (mặc định available).
 */
export function mergeWatchlistFilter(base: FeedFilter, sp: SP): FeedFilter {
  const ui = parseFilter(sp);
  const out: FeedFilter = { ...base };
  if (ui.dnsStatus !== undefined || str(sp.dns)) out.dnsStatus = ui.dnsStatus; // mặc định available
  if (ui.since) out.since = ui.since;
  if (ui.q) out.q = ui.q;
  if (ui.tld?.length) out.tld = ui.tld;
  if (ui.keywords?.length) out.keywords = ui.keywords;
  for (const k of ['minLen', 'maxLen', 'minScore', 'maxScore', 'minAge', 'maxAge'] as const) {
    if (ui[k] != null) out[k] = ui[k];
  }
  out.sort = ui.sort;
  return out;
}

/** Lọc FeedRow[] trong bộ nhớ theo filter (cho watchlist ★ favorite — không query SQL được). */
export function matchesFilter(r: FeedRow, f: FeedFilter): boolean {
  if (f.dnsStatus && r.dnsStatus !== f.dnsStatus) return false;
  if (f.tld?.length && !f.tld.includes(r.tldType)) return false;
  if (f.minLen != null && r.length < f.minLen) return false;
  if (f.maxLen != null && r.length > f.maxLen) return false;
  if (f.minScore != null && r.score < f.minScore) return false;
  if (f.maxScore != null && r.score > f.maxScore) return false;
  if (f.minAge != null && r.ageYears < f.minAge) return false;
  if (f.maxAge != null && r.ageYears > f.maxAge) return false;
  if (f.q && !r.name.includes(f.q.toLowerCase())) return false;
  if (f.keywords?.length && !f.keywords.some((k) => k.length >= 3 && r.name.includes(k.toLowerCase()))) return false;
  if (f.since) {
    const t = r.freedAt?.getTime() ?? 0;
    const now = Date.now();
    const days = f.since === 'today' ? 1 : f.since === '7d' ? 7 : f.since === '30d' ? 30 : 90;
    if (now - t > days * 86_400_000) return false;
  }
  return true;
}
