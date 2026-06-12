import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { getDb, closeDb } from '../db/client';
import { domains, scores } from '../db/schema';
import { topUnscored } from './rerank-claude';
import { hasLocalDb as hasDb } from '../test/local-db';

/**
 * Khóa hành vi chọn ứng viên AI rerank (T1 từ eng review):
 * CHỈ `.vn` gốc, freed trong 48h, chưa chấm AI, không viết tắt — cao điểm trước.
 * Regress lọc sai = đốt quota subscription vào đuôi rẻ / domain cũ.
 */
const d = hasDb ? describe : describe.skip;

let seq = 0;
async function seed(
  name: string,
  tldType: string,
  opts: { freedHoursAgo?: number; ai?: number | null; isAbbr?: boolean; score?: number } = {},
) {
  const { freedHoursAgo = 1, ai = null, isAbbr = false, score = 70 } = opts;
  const db = getDb();
  const label = name.split('.')[0]!;
  await db.insert(domains).values({
    name,
    label,
    tldType,
    sourceId: ++seq,
    status: 'freed',
    length: label.length,
    ageYears: 2,
    freedAt: new Date(Date.now() - freedHoursAgo * 3_600_000),
  } as typeof domains.$inferInsert);
  await db.insert(scores).values({
    name,
    score,
    scoreVersion: 2,
    reasons: [],
    isAbbr,
    aiBrandability: ai,
  } as typeof scores.$inferInsert);
}

d('topUnscored (integration)', () => {
  beforeAll(async () => {
    const db = getDb();
    await db.execute(sql`truncate table domains, domain_events, scores restart identity cascade`);
    await seed('moinhat.vn', 'vn'); //                        ✓ ứng viên chuẩn
    await seed('caohon.vn', 'vn', { score: 90 }); //          ✓ điểm cao hơn → đứng trước
    await seed('duoire.com.vn', 'com.vn'); //                 ✗ không phải .vn gốc
    await seed('cu.vn', 'vn', { freedHoursAgo: 72 }); //      ✗ ngoài cửa sổ 48h
    await seed('dacham.vn', 'vn', { ai: 80 }); //             ✗ đã có điểm AI
    await seed('vt.vn', 'vn', { isAbbr: true }); //           ✗ viết tắt
  });
  afterAll(() => closeDb());

  it('chỉ lấy .vn gốc trong 48h chưa chấm AI, xếp điểm cao trước', async () => {
    const rows = await topUnscored(100);
    expect(rows.map((r) => r.name)).toEqual(['caohon.vn', 'moinhat.vn']);
  });

  it('tôn trọng limit (trần an toàn)', async () => {
    const rows = await topUnscored(1);
    expect(rows.map((r) => r.name)).toEqual(['caohon.vn']);
  });
});
