import { NextResponse } from 'next/server';
import { getCurrentUser, isBuyOwner } from '../../../src/lib/auth';
import { bknsLookup, bknsTldId, bknsPayments, bknsOrder } from '../../../src/lib/bkns';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function validDomain(d: string): boolean {
  return /^[a-z0-9.-]{3,80}$/.test(d) && d.includes('.');
}

async function gate() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: 'cần đăng nhập', login: true }, { status: 401 }) };
  if (!isBuyOwner(user.email)) {
    return { error: NextResponse.json({ error: 'tài khoản chưa được cấp quyền mua' }, { status: 403 }) };
  }
  return { user };
}

/** Thông tin để dựng form mua: giá + tld_id + phương thức thanh toán. GET ?domain= */
export async function GET(req: Request) {
  const g = await gate();
  if (g.error) return g.error;
  const domain = new URL(req.url).searchParams.get('domain')?.trim().toLowerCase() ?? '';
  if (!validDomain(domain)) return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  try {
    const [lk, tldId, payments] = await Promise.all([bknsLookup(domain), bknsTldId(domain), bknsPayments()]);
    if (!lk.available) return NextResponse.json({ error: 'domain đã được đăng ký' }, { status: 409 });
    return NextResponse.json({ domain, price: lk.registerPrice, tldId, payments });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi đặt đơn' }, { status: 502 });
  }
}

/** Đặt đơn đăng ký domain. POST { domain, years, payMethod, registrant? } */
export async function POST(req: Request) {
  const g = await gate();
  if (g.error) return g.error;
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    /* noop */
  }
  const domain = String(body.domain ?? '').trim().toLowerCase();
  const years = String(body.years ?? '1');
  const payMethod = Number(body.payMethod);
  if (!validDomain(domain) || !Number.isFinite(payMethod)) {
    return NextResponse.json({ error: 'thiếu domain hoặc phương thức thanh toán' }, { status: 400 });
  }
  try {
    const tldId = await bknsTldId(domain);
    if (!tldId) return NextResponse.json({ error: 'không hỗ trợ đuôi domain này' }, { status: 400 });
    const result = await bknsOrder({
      name: domain,
      years,
      tldId,
      payMethod,
      registrant: body.registrant && typeof body.registrant === 'object' ? body.registrant : undefined,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi đặt đơn' }, { status: 502 });
  }
}
