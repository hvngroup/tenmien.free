import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Từ điển cho việc phát hiện "tên miền có nghĩa".
 *
 * Đây là INTERFACE + seed nhỏ. Bản đầy đủ sẽ nạp từ file dữ liệu:
 *   - âm tiết tiếng Việt (~7000, nguồn mở)
 *   - English wordlist (SCOWL/words)
 *   - brand list tự soạn
 * (xem TODO loadDictionaries bên dưới). Seed này đủ để thuật toán + test chạy ngay.
 */
export interface Dictionaries {
  /** Âm tiết tiếng Việt hợp lệ (không dấu), vd "may", "tinh", "anh", "hung". */
  viSyllables: Set<string>;
  /** Từ tiếng Anh phổ biến. */
  enWords: Set<string>;
  /** Brand / từ khóa giá trị cao. */
  brands: Set<string>;
}

// Seed nhỏ — đủ cho thuật toán segmentation + unit test. Thay bằng file đầy đủ sau.
const VI_SEED = [
  'may', 'tinh', 'anh', 'hung', 'cach', 'nau', 'an', 'nha', 'dat', 'xe', 'hoa',
  'viet', 'nam', 'bao', 'nguoi', 'dep', 'shop', 'mua', 'ban', 'gia', 're', 'sach',
  'thach', 'tai', 'chinh', 'vang', 'bac', 'tien', 'game', 'casino', 'bong', 'da',
];
const EN_SEED = [
  'sneaker', 'town', 'home', 'shop', 'market', 'mart', 'tech', 'cloud', 'data',
  'pay', 'bank', 'crypto', 'coin', 'game', 'play', 'win', 'gold', 'silk', 'tools',
  'tropico', 'mesmeric',
];
const BRAND_SEED = [
  'shopee', 'lazada', 'tiki', 'vingroup', 'fpt', 'viettel', 'momo', 'zalo',
];

/** Từ điển seed (đồng bộ, dùng được ngay cho test + dev). */
export const seedDictionaries: Dictionaries = {
  viSyllables: new Set(VI_SEED),
  enWords: new Set(EN_SEED),
  brands: new Set(BRAND_SEED),
};

/**
 * Nạp từ điển đầy đủ từ data/*.txt (build bằng `bun run scripts/build-dicts.ts`):
 * en-words ~10k, vi-syllables ~2.9k (ASCII-fold), brands. Cache singleton.
 * Thiếu file → fallback seed (để dev/test không vỡ).
 */
let _cache: Dictionaries | undefined;

/**
 * Lọc nhiễu: từ/âm tiết THẬT luôn có nguyên âm và ≥2 ký tự. File nguồn lẫn chữ cái
 * đơn (a–z) + acronym không nguyên âm (clb, gdp, db, nv…) → segment phủ được mọi chuỗi
 * rác, khiến viết tắt không bị phát hiện. Brand giữ nguyên (fpt, ibm… acronym hợp lệ).
 */
const hasVowel = (w: string) => /[aeiouy]/.test(w);
const denoise = (set: Set<string>) => new Set([...set].filter((w) => w.length >= 2 && hasVowel(w)));

export function loadDictionaries(): Dictionaries {
  if (_cache) return _cache;
  try {
    const dir = join(import.meta.dirname, '..', '..', 'data');
    const read = (f: string) =>
      new Set(
        readFileSync(join(dir, f), 'utf8')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      );
    _cache = {
      enWords: denoise(read('en-words.txt')),
      viSyllables: denoise(read('vi-syllables.txt')),
      brands: read('brands.txt'),
    };
  } catch {
    _cache = seedDictionaries;
  }
  return _cache;
}
