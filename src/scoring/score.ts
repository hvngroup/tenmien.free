import { type Dictionaries, seedDictionaries } from './dictionaries.js';

/**
 * Chấm điểm độ hấp dẫn của một tên miền giải phóng (thang 0–100).
 * HÀM THUẦN — không I/O, dễ unit-test từng thành phần. Đổi từ điển/keyword → bump
 * SCORE_VERSION để recompute.
 *
 *   score = length + meaningful-word + age + tld + hot-keyword   (cắt ở 100)
 *
 * `reasons` ghi từng thành phần để feed minh bạch vì sao điểm cao/thấp.
 */
export const SCORE_VERSION = 1;

export interface ScoreInput {
  /** Nhãn không có đuôi, vd "maytinhanhung" (từ field domainLabel của nguồn). */
  label: string;
  /** Đuôi/SLD, vd "vn", "com.vn", "io.vn" (field sldName). */
  sld: string;
  /** Tuổi đời (năm). */
  ageYears: number;
}

export interface ScoreResult {
  score: number;
  version: number;
  reasons: { factor: string; points: number; detail?: string }[];
}

/** Danh sách keyword "nóng" (giá trị cao). Mở rộng dần. */
const HOT_KEYWORDS = [
  'casino', 'bet', 'game', 'vang', 'gold', 'bank', 'pay', 'crypto', 'coin',
  'shop', 'mua', 'ban', 'tien', 'taichinh', 'forex',
];

const TLD_POINTS: Record<string, number> = {
  vn: 15,
  'com.vn': 10,
  'net.vn': 10,
  'io.vn': 5,
  'id.vn': 5,
  'edu.vn': 5,
};

function lengthPoints(len: number): number {
  if (len <= 4) return 30;
  if (len <= 7) return 20;
  if (len <= 10) return 10;
  return 0;
}

/**
 * Tách nhãn thành chuỗi token dựa trên âm tiết VN + từ EN + brand.
 * Dùng QUY HOẠCH ĐỘNG tối đa số ký tự được phủ (greedy longest-match không tối ưu:
 * vd "anhung" greedy lấy "anh" rồi kẹt "ung", trong khi "an"+"hung" phủ hết).
 * Tie-break: ít token hơn. Trả về { tokens, covered } với covered = phủ/tổng (0..1).
 */
export function segment(
  label: string,
  dicts: Dictionaries,
): { tokens: string[]; covered: number } {
  const s = label.toLowerCase();
  const n = s.length;
  const isWord = (w: string) =>
    dicts.viSyllables.has(w) || dicts.enWords.has(w) || dicts.brands.has(w);

  // dp[i] = trạng thái tốt nhất cho prefix s[0..i): {covered, tokenCount, word, from}
  type Cell = { covered: number; tokens: number; word: string | null; from: number };
  const dp: Cell[] = Array.from({ length: n + 1 }, () => ({
    covered: 0,
    tokens: 0,
    word: null as string | null,
    from: -1,
  }));

  for (let i = 1; i <= n; i++) {
    // mặc định: bỏ qua ký tự i-1 (không phủ)
    let best: Cell = {
      covered: dp[i - 1]!.covered,
      tokens: dp[i - 1]!.tokens,
      word: null,
      from: i - 1,
    };
    // thử mọi từ kết thúc ở i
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

  // truy vết token
  const tokens: string[] = [];
  let i = n;
  while (i > 0) {
    const cell = dp[i]!;
    if (cell.word) {
      tokens.unshift(cell.word);
      i = cell.from;
    } else {
      i = cell.from; // bỏ qua 1 ký tự
    }
  }
  return { tokens, covered: n ? dp[n]!.covered / n : 0 };
}

function meaningfulPoints(
  label: string,
  dicts: Dictionaries,
): { points: number; detail: string } {
  const clean = label.replace(/[^a-z0-9]/gi, '').toLowerCase();
  // khớp trực tiếp brand / từ nguyên
  if (dicts.brands.has(clean)) return { points: 25, detail: `brand:${clean}` };
  if (dicts.enWords.has(clean) || dicts.viSyllables.has(clean)) {
    return { points: 25, detail: `whole-word:${clean}` };
  }
  const { tokens, covered } = segment(clean, dicts);
  if (covered >= 0.99 && tokens.length > 0) {
    return { points: 25, detail: `segmented:${tokens.join('+')}` };
  }
  if (covered >= 0.6) {
    return {
      points: Math.round(25 * covered),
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

  const lp = lengthPoints(input.label.length);
  reasons.push({ factor: 'length', points: lp, detail: `${input.label.length} chars` });

  const mp = meaningfulPoints(input.label, dicts);
  reasons.push({ factor: 'meaningful', points: mp.points, detail: mp.detail });

  const ap = Math.min(20, Math.max(0, Math.round(input.ageYears * 2)));
  reasons.push({ factor: 'age', points: ap, detail: `${input.ageYears}y` });

  const tp = TLD_POINTS[input.sld] ?? 0;
  reasons.push({ factor: 'tld', points: tp, detail: input.sld });

  const clean = input.label.toLowerCase();
  const hits = HOT_KEYWORDS.filter((k) => clean.includes(k));
  const kp = Math.min(30, hits.length * 10);
  if (kp > 0) reasons.push({ factor: 'keyword', points: kp, detail: hits.join(',') });

  const raw = lp + mp.points + ap + tp + kp;
  const total = Math.min(100, raw);
  return { score: total, version: SCORE_VERSION, reasons };
}
