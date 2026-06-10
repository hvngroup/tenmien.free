import { NextResponse } from 'next/server';
import { bknsLookup } from '../../../src/lib/bkns';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Các đuôi .vn phổ biến để kiểm tra song song (kiểu domainr). */
const TLDS = ['vn', 'com.vn', 'net.vn', 'org.vn', 'info.vn', 'biz.vn', 'pro.vn', 'io.vn', 'ai.vn'];

/**
 * Domainr-style: nhập 1 TÊN → check availability + giá trên nhiều đuôi .vn cùng lúc.
 * GET ?name=shopee  (tự bỏ đuôi nếu người dùng gõ cả đuôi)
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('name')?.trim().toLowerCase() ?? '';
  // lấy phần SLD (bỏ đuôi nếu có): "shopee.com.vn" → "shopee"
  const sld = raw.replace(/^https?:\/\//, '').replace(/\/.*$/, '').split('.')[0];
  if (!sld || !/^[a-z0-9-]{1,40}$/.test(sld)) {
    return NextResponse.json({ error: 'tên không hợp lệ' }, { status: 400 });
  }

  const results = await Promise.all(
    TLDS.map(async (tld) => {
      const domain = `${sld}.${tld}`;
      try {
        const r = await bknsLookup(domain);
        return { domain, tld, available: r.available, premium: r.premium, price: r.registerPrice, error: false };
      } catch {
        return { domain, tld, available: null, premium: false, price: undefined, error: true };
      }
    }),
  );

  return NextResponse.json({ name: sld, results });
}
