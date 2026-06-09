import { NextResponse } from 'next/server';
import { fetchWhois } from '../../../src/lib/whois';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Full whois .vn (BKNS) cho 1 domain — dùng khi user bấm "xem whois" trên domain đã đăng ký. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('domain')?.trim().toLowerCase() ?? '';
  if (!raw || !/^[a-z0-9.-]{3,80}$/.test(raw) || !raw.includes('.')) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }
  try {
    const data = await fetchWhois(raw);
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'lỗi whois' },
      { status: 502 },
    );
  }
}
