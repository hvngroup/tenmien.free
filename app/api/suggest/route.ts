import { NextResponse } from 'next/server';
import { suggestDomains } from '../../../src/lib/ai';
import { bknsLookup } from '../../../src/lib/bkns';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45; // AI + nhiều lookup BKNS

/**
 * Gợi ý tên miền .vn dựa trên từ khoá user gõ (page Kiểm tra).
 * GET ?kw=vận chuyển đà nẵng → AI sinh 8 tên brandable → check .vn còn trống không.
 */
export async function GET(req: Request) {
  const kw = new URL(req.url).searchParams.get('kw')?.trim() ?? '';
  if (kw.length < 2) return NextResponse.json({ error: 'từ khoá quá ngắn' }, { status: 400 });

  try {
    const ideas = await suggestDomains(kw);
    const results = await Promise.all(
      ideas.map(async (it) => {
        const domain = `${it.sld}.vn`;
        try {
          const r = await bknsLookup(domain);
          return {
            sld: it.sld,
            domain,
            why: it.why,
            available: r.available,
            premium: r.premium,
            price: r.registerPrice,
            error: false,
          };
        } catch {
          return { sld: it.sld, domain, why: it.why, available: null, premium: false, price: undefined, error: true };
        }
      }),
    );
    // ưu tiên còn trống lên đầu
    results.sort((a, b) => Number(b.available === true) - Number(a.available === true));
    return NextResponse.json({ keyword: kw, results });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi gợi ý' }, { status: 500 });
  }
}
