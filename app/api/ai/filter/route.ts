import { NextResponse } from 'next/server';
import { parseFilter } from '../../../../src/lib/ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** NL tiếng Việt → bộ lọc có cấu trúc (Haiku). POST { query }. */
export async function POST(req: Request) {
  let query = '';
  try {
    query = (await req.json())?.query?.toString().trim() ?? '';
  } catch {
    /* noop */
  }
  if (!query || query.length > 300) {
    return NextResponse.json({ error: 'query trống hoặc quá dài' }, { status: 400 });
  }
  try {
    const filter = await parseFilter(query);
    return NextResponse.json({ filter });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi AI' }, { status: 502 });
  }
}
