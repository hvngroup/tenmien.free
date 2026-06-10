import { type Dictionaries, seedDictionaries } from './dictionaries';

/**
 * Chấm điểm độ hấp dẫn của một tên miền giải phóng (thang 0–100).
 * HÀM THUẦN — không I/O, dễ unit-test. Đổi từ điển/công thức → bump SCORE_VERSION.
 *
 *   score = length(chỉ khi PHÁT ÂM ĐƯỢC) + meaningful + age + tld + hot-keyword  (cắt 100)
 *
 * v2: nghĩa là yếu tố lớn nhất; "ngắn" chỉ đáng giá khi phát âm được (viết tắt rác
 * như pnvn/bdbf/cmas KHÔNG được điểm length). `isAbbr` cờ tên viết tắt để LOẠI khỏi feed.
 */
export const SCORE_VERSION = 2;

export interface ScoreInput {
  /** Nhãn không có đuôi, vd "maytinhanhung". */
  label: string;
  /** Đuôi/SLD, vd "vn", "com.vn", "io.vn". */
  sld: string;
  /** Tuổi đời (năm). */
  ageYears: number;
}

export interface ScoreResult {
  score: number;
  version: number;
  /** Tên viết tắt / không phát âm được → loại khỏi feed. */
  isAbbr: boolean;
  reasons: { factor: string; points: number; detail?: string }[];
}

/** Keyword "nóng" (giá trị thương mại cao). */
const HOT_KEYWORDS = [
  'casino', 'bet', 'game', 'vang', 'gold', 'bank', 'pay', 'crypto', 'coin',
  'shop', 'mua', 'ban', 'tien', 'taichinh', 'forex', 'vay', 'loan', 'nha', 'dat',
];

const TLD_POINTS: Record<string, number> = {
  vn: 15,
  'com.vn': 10,
  'net.vn': 8,
  'org.vn': 5,
  'io.vn': 5,
  'ai.vn': 5,
  'id.vn': 5,
  'edu.vn': 4,
};

const VOWELS = /[aeiouy]/g;

/** Độ dài cụm phụ âm liên tiếp dài nhất (phát âm khó → viết tắt). */
function maxConsonantRun(s: string): number {
  let max = 0;
  let cur = 0;
  for (const ch of s) {
    if ('aeiouy'.includes(ch)) {
      cur = 0;
    } else {
      cur += 1;
      if (cur > max) max = cur;
    }
  }
  return max;
}

/**
 * Tách nhãn thành token dựa trên âm tiết VN + từ EN + brand (quy hoạch động, tối đa
 * số ký tự được phủ; tie-break ít token hơn). Trả { tokens, covered } với covered = phủ/tổng.
 */
export function segment(
  label: string,
  dicts: Dictionaries,
): { tokens: string[]; covered: number } {
  const s = label.toLowerCase();
  const n = s.length;
  const isWord = (w: string) =>
    dicts.viSyllables.has(w) || dicts.enWords.has(w) || dicts.brands.has(w);

  type Cell = { covered: number; tokens: number; word: string | null; from: number };
  const dp: Cell[] = Array.from({ length: n + 1 }, () => ({
    covered: 0,
    tokens: 0,
    word: null as string | null,
    from: -1,
  }));

  for (let i = 1; i <= n; i++) {
    let best: Cell = {
      covered: dp[i - 1]!.covered,
      tokens: dp[i - 1]!.tokens,
      word: null,
      from: i - 1,
    };
    const lo = Math.max(0, i - 12);
    for (let j = lo; j < i; j++) {
      const cand = s.slice(j, i);
      if (!isWord(cand)) continue;
      const prev = dp[j]!;
      const cov = prev.covered + cand.length;
      const tok = prev.tokens + 1;
      if (cov > best.covered || (cov === best.covered && tok < best.tokens)) {
        best = { covered: cov, tokens: tok, word: cand, from: j };
      }
    }
    dp[i] = best;
  }

  const tokens: string[] = [];
  let i = n;
  while (i > 0) {
    const cell = dp[i]!;
    if (cell.word) {
      tokens.unshift(cell.word);
      i = cell.from;
    } else {
      i = cell.from;
    }
  }
  return { tokens, covered: n ? dp[n]!.covered / n : 0 };
}

/**
 * Tên viết tắt / không phát âm được: KHÔNG ghép thành từ + ngắn + thiếu nguyên âm.
 * vd pnvn, bdbf (0 nguyên âm), cmas, bbu, vnif (ngắn, ít nguyên âm, không ghép được).
 * Brand/từ thật (fpt, ibm…) và domain có số KHÔNG bị tính là viết tắt.
 */
export function isAbbreviation(label: string, dicts: Dictionaries): boolean {
  const clean = label.replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (clean.length < 2) return false;
  if (/\d/.test(clean)) return false; // có số → lớp giá trị khác
  if (dicts.brands.has(clean) || dicts.enWords.has(clean) || dicts.viSyllables.has(clean)) {
    return false;
  }
  const { tokens, covered } = segment(clean, dicts);
  // ghép GẦN HẾT thành từ thật (token ≥2) → có nghĩa, không phải viết tắt
  if (covered >= 0.9 && tokens.length > 0 && tokens.every((t) => t.length >= 2)) return false;
  const vowels = (clean.match(VOWELS) || []).length;
  if (vowels === 0) return true; // toàn phụ âm (pnvn, bdbf)
  const ratio = vowels / clean.length;
  // ngắn + (ít nguyên âm HOẶC cụm phụ âm dài) → acronym, không phải từ tự chế brandable
  if (clean.length <= 6 && (ratio < 0.34 || maxConsonantRun(clean) >= 3)) return true;
  return false;
}

function lengthPoints(len: number, abbr: boolean): number {
  if (abbr) return 0; // "ngắn" chỉ đáng giá khi phát âm được
  if (len <= 4) return 18;
  if (len <= 7) return 12;
  if (len <= 10) return 6;
  return 0;
}

function meaningfulPoints(
  label: string,
  dicts: Dictionaries,
): { points: number; detail: string } {
  const clean = label.replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (dicts.brands.has(clean)) return { points: 40, detail: `brand:${clean}` };
  if (dicts.enWords.has(clean) || dicts.viSyllables.has(clean)) {
    return { points: 40, detail: `whole-word:${clean}` };
  }
  const { tokens, covered } = segment(clean, dicts);
  if (covered >= 0.99 && tokens.length > 0) {
    return { points: 38, detail: `segmented:${tokens.join('+')}` };
  }
  if (covered >= 0.6) {
    return {
      points: Math.round(38 * covered),
      detail: `partial(${Math.round(covered * 100)}%):${tokens.join('+')}`,
    };
  }
  return { points: 0, detail: 'no-meaning' };
}

export function score(
  input: ScoreInput,
  dicts: Dictionaries = seedDictionaries,
): ScoreResult {
  const reasons: ScoreResult['reasons'] = [];
  const abbr = isAbbreviation(input.label, dicts);

  const lp = lengthPoints(input.label.length, abbr);
  reasons.push({ factor: 'length', points: lp, detail: `${input.label.length} chars${abbr ? ' (viết tắt → 0)' : ''}` });

  const mp = meaningfulPoints(input.label, dicts);
  reasons.push({ factor: 'meaningful', points: mp.points, detail: mp.detail });

  const ap = Math.min(12, Math.max(0, Math.round(input.ageYears * 1.5)));
  reasons.push({ factor: 'age', points: ap, detail: `${input.ageYears}y` });

  const tp = TLD_POINTS[input.sld] ?? 0;
  reasons.push({ factor: 'tld', points: tp, detail: input.sld });

  const clean = input.label.toLowerCase();
  const hits = HOT_KEYWORDS.filter((k) => clean.includes(k));
  const kp = Math.min(18, hits.length * 9);
  if (kp > 0) reasons.push({ factor: 'keyword', points: kp, detail: hits.join(',') });

  if (abbr) reasons.push({ factor: 'abbr', points: 0, detail: 'tên viết tắt — loại khỏi feed' });

  const raw = lp + mp.points + ap + tp + kp;
  const total = Math.min(100, raw);
  return { score: total, version: SCORE_VERSION, isAbbr: abbr, reasons };
}
