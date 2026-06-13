/**
 * Backfill .vn freed lịch sử từ API portal.inet.vn (cùng nguồn VNNIC, JSON sạch).
 * Pull mọi .vn gốc từ 2025-11-01 → nay → insert domains + heuristic score (KHÔNG đụng
 * pollState/high-water của poller hằng ngày, KHÔNG bắn alert) → DNS check để biết
 * cái nào CHƯA đăng ký (available).
 *
 *   API: POST https://portal.inet.vn/api/v1/domain/available  (auth cookie sid JWT)
 *   field trả về khớp 1-1 FreedDomainRow (id/domainName/domainLabel/sldName/deletedDate/domainAge)
 *
 * Token hết hạn ~24h → chỉ dùng cho backfill 1 lần. Truyền qua env INET_COOKIE (không commit).
 *   INET_COOKIE='ssid=...; sid=...' bun run scripts/backfill-inet.ts [--no-dns]
 */
import { getDb, closeDb } from '../src/db/client';
import { domains, domainEvents, scores } from '../src/db/schema';
import { score } from '../src/scoring/score';
import { loadDictionaries } from '../src/scoring/dictionaries';
import { runDnsCheck } from '../src/alerts/dnscheck';

const API = 'https://portal.inet.vn/api/v1/domain/available';
const COOKIE = process.env.INET_COOKIE ?? '';
const DATE_BEGIN = '2025-11-01T00:00:00.000Z';
const DATE_END = new Date().toISOString();
const PAGE = 1000;
const CHUNK = 500;

interface Row {
  id: number;
  domainName: string;
  domainLabel: string;
  sldName: string;
  deletedDate: string;
  creationTime: string;
  domainAge: number;
}

function chunk<T>(a: T[], n: number): T[][] {
  const o: T[][] = [];
  for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n));
  return o;
}

async function fetchPage(number: number): Promise<{ rows: Row[]; total: number }> {
  const res = await fetch(API, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://portal.inet.vn',
      referer: 'https://portal.inet.vn/list-service/domain/domain-available',
      cookie: COOKIE,
    },
    body: JSON.stringify({
      data: [],
      pagination: { size: PAGE, number, date_begin: DATE_BEGIN, date_end: DATE_END },
      domain: { domainName: '', sldName: 'vn' }, // CHỈ .vn gốc
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = (await res.json()) as { code: number; values?: { content?: Row[]; totalElements?: number } };
  if (j.code !== 200 || !j.values) throw new Error(`API code ${j.code} (token hết hạn? đăng nhập lại lấy cookie sid mới)`);
  return { rows: j.values.content ?? [], total: j.values.totalElements ?? 0 };
}

async function main() {
  if (!COOKIE.includes('sid=')) {
    console.error('THIẾU INET_COOKIE (cần chuỗi "ssid=...; sid=..."). Lấy từ cURL DevTools, truyền qua env.');
    process.exit(1);
  }
  const db = getDb();
  const dicts = loadDictionaries();

  // ---- Phase 1: pull + insert ----
  const first = await fetchPage(1);
  const pages = Math.ceil(first.total / PAGE);
  console.log(`[inet] .vn freed 2025-11 → nay: ${first.total} domain, ${pages} trang × ${PAGE}`);

  let pulled = 0;
  let inserted = 0;
  for (let p = 1; p <= pages; p++) {
    const { rows } = p === 1 ? first : await fetchPage(p);
    const clean = rows.filter((r) => r.domainName && r.domainLabel && r.sldName === 'vn');
    pulled += clean.length;

    for (const c of chunk(clean, CHUNK)) {
      const ins = await db
        .insert(domains)
        .values(
          c.map((r) => ({
            name: r.domainName,
            label: r.domainLabel,
            tldType: r.sldName,
            length: r.domainLabel.length,
            ageYears: r.domainAge,
            status: 'freed' as const,
            sourceId: r.id,
            freedAt: new Date(r.creationTime),
          })),
        )
        .onConflictDoNothing()
        .returning({ name: domains.name });
      inserted += ins.length;
      // event log: chỉ ghi cho domain MỚI insert (tránh dup khi chạy lại backfill)
      const insSet = new Set(ins.map((x) => x.name));
      const evRows = c.filter((r) => insSet.has(r.domainName));
      if (evRows.length)
        await db
          .insert(domainEvents)
          .values(evRows.map((r) => ({ name: r.domainName, eventType: 'freed' as const, revokeDate: r.deletedDate, sourceId: r.id })));
      await db
        .insert(scores)
        .values(
          c.map((r) => {
            const s = score({ label: r.domainLabel, sld: r.sldName, ageYears: r.domainAge }, dicts);
            return { name: r.domainName, score: s.score, scoreVersion: s.version, reasons: s.reasons, isAbbr: s.isAbbr };
          }),
        )
        .onConflictDoNothing();
    }
    if (p % 5 === 0 || p === pages) console.log(`[inet] trang ${p}/${pages} · pulled ${pulled} · insert mới ${inserted}`);
  }
  console.log(`[inet] PULL XONG: ${pulled} .vn (mới ${inserted}, trùng ${pulled - inserted})`);

  // ---- Phase 2: DNS check (cái nào CHƯA đăng ký) ----
  if (process.argv.includes('--no-dns')) {
    console.log('[inet] bỏ qua DNS (--no-dns)');
  } else {
    console.log('[inet] DNS check (nulls-first → đám mới trước)…');
    const r = await runDnsCheck({ limit: pulled + 2000, concurrency: 40 });
    console.log(`[inet] DNS: checked ${r.checked} · CHƯA đăng ký (available) ${r.available} · đã đăng ký ${r.taken}`);
  }
  await closeDb();
  process.exit(0);
}

main().catch(async (e) => {
  console.error('[inet] LỖI:', e instanceof Error ? e.message : e);
  await closeDb();
  process.exit(1);
});
