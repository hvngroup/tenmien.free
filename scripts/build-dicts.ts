/**
 * Build từ điển cho scoring từ nguồn mở → data/*.txt.
 *   bun run scripts/build-dicts.ts
 *
 * - English: google-10000-english (top 10k common words).
 * - Vietnamese: Viet74K → tách âm tiết → ASCII-fold (bỏ dấu, đ→d) → dedupe.
 * - Brands: curated.
 *
 * Domain label không dấu nên từ điển VN phải ASCII-fold để khớp ("máy"→"may").
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const EN_URL =
  'https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english.txt';
const VI_URL =
  'https://raw.githubusercontent.com/duyet/vietnamese-wordlist/master/Viet74K.txt';

const DATA_DIR = join(import.meta.dirname, '..', 'data');

/** Bỏ dấu tiếng Việt → ASCII. */
function asciiFold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // bỏ dấu combining
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

async function fetchText(url: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`fetch ${url}: ${r.status}`);
  return r.text();
}

async function main() {
  mkdirSync(DATA_DIR, { recursive: true });

  // English: alpha-only, length >= 2
  const enRaw = await fetchText(EN_URL);
  const en = new Set<string>();
  for (const w of enRaw.split(/\s+/)) {
    const c = w.toLowerCase().replace(/[^a-z]/g, '');
    if (c.length >= 2) en.add(c);
  }
  writeFileSync(join(DATA_DIR, 'en-words.txt'), [...en].sort().join('\n') + '\n');
  console.log(`en-words.txt: ${en.size}`);

  // Vietnamese: tách âm tiết, ASCII-fold, alpha-only, length 1-7
  const viRaw = await fetchText(VI_URL);
  const vi = new Set<string>();
  for (const line of viRaw.split('\n')) {
    for (const tok of line.split(/[\s\-_]+/)) {
      const c = asciiFold(tok).replace(/[^a-z]/g, '');
      if (c.length >= 1 && c.length <= 7) vi.add(c);
    }
  }
  writeFileSync(join(DATA_DIR, 'vi-syllables.txt'), [...vi].sort().join('\n') + '\n');
  console.log(`vi-syllables.txt: ${vi.size}`);

  // Brands: curated (mở rộng dần)
  const brands = [
    'shopee', 'lazada', 'tiki', 'sendo', 'vingroup', 'vinfast', 'fpt', 'viettel',
    'momo', 'zalo', 'vnpay', 'grab', 'shopify', 'google', 'apple', 'amazon',
    'tiktok', 'facebook', 'netflix', 'binance',
  ];
  writeFileSync(join(DATA_DIR, 'brands.txt'), brands.sort().join('\n') + '\n');
  console.log(`brands.txt: ${brands.length}`);
}

main().catch((e) => {
  console.error('build-dicts FAILED:', e);
  process.exit(1);
});
