/**
 * Filter dùng CHUNG cho feed (dịch sang SQL) và alert-matcher (match in-memory).
 * Định nghĩa shape một chỗ (DRY) — feed query mirror các field này sang SQL,
 * matcher dùng matchesFilter() thuần dưới đây.
 */
export interface DomainFilter {
  tld?: string[]; // khớp nếu thuộc danh sách đuôi
  minLen?: number; // độ dài nhãn >= minLen
  maxLen?: number; // độ dài nhãn <= maxLen
  minScore?: number; // điểm >= minScore
  keywords?: string[]; // khớp nếu tên chứa BẤT KỲ keyword (OR), không phân biệt hoa thường
}

export interface MatchableDomain {
  name: string;
  tldType: string;
  length: number;
  score: number;
}

/** Một domain có khớp filter không. Hàm thuần — dễ test. */
export function matchesFilter(d: MatchableDomain, f: DomainFilter): boolean {
  if (f.tld?.length && !f.tld.includes(d.tldType)) return false;
  if (f.minLen != null && d.length < f.minLen) return false;
  if (f.maxLen != null && d.length > f.maxLen) return false;
  if (f.minScore != null && d.score < f.minScore) return false;
  if (f.keywords?.length) {
    const n = d.name.toLowerCase();
    if (!f.keywords.some((k) => n.includes(k.toLowerCase()))) return false;
  }
  return true;
}
