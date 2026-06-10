import { NextResponse } from 'next/server';
import { fetchWhois } from '../../../src/lib/whois';
import { bknsLookup } from '../../../src/lib/bkns';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Full whois .vn (BKNS) + giá đăng ký (registrar API). Cho "xem whois" + checker. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('domain')?.trim().toLowerCase() ?? '';
  if (!raw || !/^[a-z0-9.-]{3,80}$/.test(raw) || !raw.includes('.')) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }
  try {
    const [whois, lookup] = await Promise.all([
      fetchWhois(raw),
      bknsLookup(raw).catch(() => null),
    ]);
    return NextResponse.json({
      ...whois,
      // ưu tiên availability authoritative từ registrar nếu có
      status: lookup ? (lookup.available ? 'available' : 'registered') : whois.status,
      price: lookup?.registerPrice,
      premium: lookup?.premium,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi whois' }, { status: 502 });
  }
}
