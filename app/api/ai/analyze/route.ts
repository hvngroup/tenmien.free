import { NextResponse } from 'next/server';
import { analyzeDomain } from '../../../../src/lib/ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Phân tích AI 1 domain + brandability (Sonnet). GET ?domain=&score= */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const domain = u.searchParams.get('domain')?.trim().toLowerCase() ?? '';
  const scoreRaw = u.searchParams.get('score');
  const score = scoreRaw != null ? Number(scoreRaw) : undefined;
  if (!domain || !/^[a-z0-9.-]{3,80}$/.test(domain) || !domain.includes('.')) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }
  try {
    const analysis = await analyzeDomain(domain, Number.isFinite(score) ? score : undefined);
    return NextResponse.json(analysis);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi AI' }, { status: 502 });
  }
}
