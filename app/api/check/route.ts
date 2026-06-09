import { NextResponse } from 'next/server';
import { checkDomainDns } from '../../../src/alerts/dnscheck';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Check live trạng thái 1 tên miền .vn bằng DNS (dùng chung checkDomainDns với job 30').
 * có DNS → "taken" (chắc chắn) · không DNS → "likely_available" (heuristic).
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('domain')?.trim().toLowerCase() ?? '';
  if (!raw || !/^[a-z0-9.-]{3,80}$/.test(raw) || !raw.includes('.')) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }

  const { status, signals } = await checkDomainDns(raw);
  return NextResponse.json({
    domain: raw,
    status: status === 'taken' ? 'taken' : 'likely_available',
    signals,
    note:
      status === 'taken'
        ? 'Có bản ghi DNS → đã có người đăng ký & cấu hình.'
        : 'Chưa thấy bản ghi DNS → nhiều khả năng còn trống (heuristic, chưa chắc 100%).',
  });
}
