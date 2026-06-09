import { NextResponse } from 'next/server';
import dns from 'node:dns/promises';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Check nhanh trạng thái 1 tên miền .vn bằng DNS (chạy được mọi nơi, kể cả Vercel —
 * KHÔNG cần whois/RDAP vốn bị VNNIC chặn).
 *
 *   có NS / SOA / A  → đã có người dùng (đã đăng ký + cấu hình) → "taken" (chắc chắn)
 *   không có DNS nào → "likely_available" (HEURISTIC: đăng ký mà chưa set DNS vẫn không
 *                       có record, nên đây là gợi ý, không tuyệt đối)
 *
 * Whois authoritative (BKNS API có key) có thể thêm sau để chắc 100%.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('domain')?.trim().toLowerCase() ?? '';
  if (!raw || !/^[a-z0-9.-]{3,80}$/.test(raw)) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }

  const signals: Record<string, boolean> = { ns: false, soa: false, a: false };
  await Promise.all([
    dns.resolveNs(raw).then((r) => { signals.ns = r.length > 0; }).catch(() => {}),
    dns.resolveSoa(raw).then((r) => { signals.soa = !!r; }).catch(() => {}),
    dns.resolve4(raw).then((r) => { signals.a = r.length > 0; }).catch(() => {}),
  ]);

  const active = signals.ns || signals.soa || signals.a;
  return NextResponse.json({
    domain: raw,
    status: active ? 'taken' : 'likely_available',
    signals,
    note: active
      ? 'Có bản ghi DNS → đã có người đăng ký & cấu hình.'
      : 'Chưa thấy bản ghi DNS → nhiều khả năng còn trống (heuristic, chưa chắc 100%).',
  });
}
