import { eq } from 'drizzle-orm';
import { getDb } from './client';
import { domainAnalysis } from './schema';
import type { DomainAnalysis } from '../lib/ai';

export interface CachedAnalysis extends DomainAnalysis {
  model: string;
  analyzedAt: Date;
}

/** Lấy phân tích đã cache cho 1 domain (null nếu chưa có). */
export async function getAnalysis(name: string): Promise<CachedAnalysis | null> {
  const db = getDb();
  const rows = await db.select().from(domainAnalysis).where(eq(domainAnalysis.name, name)).limit(1);
  const r = rows[0];
  if (!r) return null;
  return {
    meaning: r.meaning,
    brandability: r.brandability,
    industries: r.industries as string[],
    valueEstimate: r.valueEstimate,
    verdict: r.verdict,
    worthBuying: r.worthBuying,
    model: r.model,
    analyzedAt: r.analyzedAt,
  };
}

/** Lưu/ghi đè phân tích cho 1 domain. */
export async function saveAnalysis(name: string, a: DomainAnalysis, model: string): Promise<void> {
  const db = getDb();
  await db
    .insert(domainAnalysis)
    .values({
      name,
      meaning: a.meaning,
      brandability: a.brandability,
      industries: a.industries,
      valueEstimate: a.valueEstimate,
      verdict: a.verdict,
      worthBuying: a.worthBuying,
      model,
    })
    .onConflictDoUpdate({
      target: domainAnalysis.name,
      set: {
        meaning: a.meaning,
        brandability: a.brandability,
        industries: a.industries,
        valueEstimate: a.valueEstimate,
        verdict: a.verdict,
        worthBuying: a.worthBuying,
        model,
        analyzedAt: new Date(),
      },
    });
}
