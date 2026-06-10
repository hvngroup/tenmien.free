/**
 * Backfill: chấm điểm lại TẤT CẢ domain bằng score v2 (loại viết tắt) + từ điển đầy đủ.
 * Upsert chunked vào bảng scores (score, score_version, reasons, is_abbr).
 * Chạy: bun scripts/rescore.ts   (DATABASE_URL từ .env.local — Supabase)
 */
import { sql } from 'drizzle-orm';
import { getDb } from '../src/db/client';
import { domains, scores } from '../src/db/schema';
import { score } from '../src/scoring/score';
import { loadDictionaries } from '../src/scoring/dictionaries';

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

const db = getDb();
const dicts = loadDictionaries();

const all = await db
  .select({ name: domains.name, label: domains.label, tldType: domains.tldType, ageYears: domains.ageYears })
  .from(domains);

console.log(`Rescoring ${all.length} domains (v2)…`);

const rows = all.map((d) => {
  const s = score({ label: d.label, sld: d.tldType, ageYears: d.ageYears }, dicts);
  return { name: d.name, score: s.score, scoreVersion: s.version, reasons: s.reasons, isAbbr: s.isAbbr };
});

let abbr = 0;
for (const r of rows) if (r.isAbbr) abbr++;

let done = 0;
for (const c of chunk(rows, 500)) {
  await db
    .insert(scores)
    .values(c)
    .onConflictDoUpdate({
      target: scores.name,
      set: {
        score: sql`excluded.score`,
        scoreVersion: sql`excluded.score_version`,
        reasons: sql`excluded.reasons`,
        isAbbr: sql`excluded.is_abbr`,
        updatedAt: new Date(),
      },
    });
  done += c.length;
  if (done % 2500 === 0 || done === rows.length) console.log(`  ${done}/${rows.length}`);
}

console.log(`Done. ${abbr} domain bị đánh dấu viết tắt (sẽ loại khỏi feed).`);
process.exit(0);
