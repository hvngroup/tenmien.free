import { NextResponse } from 'next/server';
import { bknsLookup } from '../../../src/lib/bkns';
import { checkDomainDns } from '../../../src/alerts/dnscheck';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function vnd(n?: number): string {
  return n != null ? n.toLocaleString('vi-VN') + 'đ' : '';
}

/**
 * Check trạng thái 1 tên miền .vn.
 * Ưu tiên BKNS registrar API (authoritative: còn trống/đã đăng ký + GIÁ đăng ký).
 * Fallback DNS heuristic nếu BKNS không phản hồi.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('domain')?.trim().toLowerCase() ?? '';
  if (!raw || !/^[a-z0-9.-]{3,80}$/.test(raw) || !raw.includes('.')) {
    return NextResponse.json({ error: 'domain không hợp lệ' }, { status: 400 });
  }

  try {
    const r = await bknsLookup(raw);
    return NextResponse.json({
      domain: raw,
      status: r.available ? 'available' : 'taken',
      source: 'registrar',
      price: r.registerPrice,
      premium: r.premium,
      note: r.available
        ? `Còn trống · đăng ký ${vnd(r.registerPrice)}/năm`
        : 'Đã có người đăng ký.',
    });
  } catch {
    // fallback: DNS heuristic
    const { status, signals } = await checkDomainDns(raw);
    return NextResponse.json({
      domain: raw,
      status: status === 'taken' ? 'taken' : 'likely_available',
      source: 'dns',
      signals,
      note:
        status === 'taken'
          ? 'Có bản ghi DNS → đã đăng ký (nguồn đăng ký không phản hồi, dùng DNS).'
          : 'Chưa thấy DNS → có thể còn trống (heuristic, nguồn đăng ký không phản hồi).',
    });
  }
}
