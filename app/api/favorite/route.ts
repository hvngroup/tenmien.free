import { NextResponse } from 'next/server';
import { getCurrentUser } from '../../../src/lib/auth';
import { toggleFavorite } from '../../../src/db/favorites';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Bật/tắt ★ cho 1 domain. Cần đăng nhập (401 nếu chưa). POST { domain }. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'cần đăng nhập', login: true }, { status: 401 });
  let domain = '';
  try {
    domain = (await req.json())?.domain?.toString().trim().toLowerCase() ?? '';
  } catch {
    /* noop */
  }
  if (!domain || !/^[a-z0-9.-]{3,80}$/.test(domain)) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }
  const favorited = await toggleFavorite(user.id, domain);
  return NextResponse.json({ favorited });
}
