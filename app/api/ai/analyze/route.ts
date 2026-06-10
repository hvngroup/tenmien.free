import { NextResponse } from 'next/server';
import { analyzeDomain, ONDEMAND_MODEL } from '../../../../src/lib/ai';
import { getAnalysis, saveAnalysis, syncBrandability } from '../../../../src/db/analysis';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Phân tích AI 1 domain + brandability (Sonnet). GET ?domain=&score=
 * Cache-first: nếu DB đã có → trả luôn (KHÔNG gọi API). Chưa có → gọi → lưu DB.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const domain = u.searchParams.get('domain')?.trim().toLowerCase() ?? '';
  const scoreRaw = u.searchParams.get('score');
  const score = scoreRaw != null ? Number(scoreRaw) : undefined;
  if (!domain || !/^[a-z0-9.-]{3,80}$/.test(domain) || !domain.includes('.')) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }

  // 1) cache DB
  const cached = await getAnalysis(domain).catch(() => null);
  if (cached) {
    // đảm bảo điểm rerank đồng bộ kể cả khi đã cache trước đó
    await syncBrandability(domain, cached.brandability).catch(() => {});
    return NextResponse.json({ ...cached, analyzedAt: cached.analyzedAt.toISOString(), cached: true });
  }

  // 2) gọi AI rồi lưu lại + đẩy brandability vào ranking
  try {
    const analysis = await analyzeDomain(domain, Number.isFinite(score) ? score : undefined, {
      model: ONDEMAND_MODEL,
    });
    await saveAnalysis(domain, analysis, ONDEMAND_MODEL).catch(() => {}); // best-effort
    await syncBrandability(domain, analysis.brandability).catch(() => {});
    return NextResponse.json({ ...analysis, model: ONDEMAND_MODEL, analyzedAt: new Date().toISOString(), cached: false });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi AI' }, { status: 502 });
  }
}
