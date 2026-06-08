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
 * TODO(dictionary): nạp wordlist đầy đủ từ file dữ liệu (data/vi-syllables.txt,
 * data/en-words.txt, data/brands.txt). Giữ cùng shape Dictionaries để score() không đổi.
 */
export function loadDictionaries(): Dictionaries {
  // Tạm trả seed; thay bằng đọc file khi có data.
  return seedDictionaries;
}
