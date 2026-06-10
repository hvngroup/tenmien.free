import { NextResponse } from 'next/server';
import { getCurrentUser } from '../../../src/lib/auth';
import { parseFilter, type ParsedFilter } from '../../../src/lib/ai';
import { upsertAlert, deleteAlert } from '../../../src/db/alerts';
import type { FeedFilter } from '../../../src/db/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function toFeedFilter(p: ParsedFilter): FeedFilter {
  return {
    tld: p.tld.length ? p.tld : undefined,
    keywords: p.keywords.length ? p.keywords : undefined,
    minLen: p.minLen ?? undefined,
    maxLen: p.maxLen ?? undefined,
    minScore: p.minScore ?? undefined,
    minAge: p.minAge ?? undefined,
    maxAge: p.maxAge ?? undefined,
    sort: p.sort ?? undefined,
  };
}

/** Tạo/ghi đè cảnh báo AI (1/user) từ mô tả NL. Cần đăng nhập. POST { description }. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'cần đăng nhập', login: true }, { status: 401 });
  let description = '';
  try {
    description = (await req.json())?.description?.toString().trim() ?? '';
  } catch {
    /* noop */
  }
  if (!description || description.length > 300) {
    return NextResponse.json({ error: 'mô tả trống hoặc quá dài' }, { status: 400 });
  }
  try {
    const parsed = await parseFilter(description);
    const filter = toFeedFilter(parsed);
    await upsertAlert(user.id, description, filter);
    return NextResponse.json({ ok: true, filter });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi AI' }, { status: 502 });
  }
}

/** Xóa cảnh báo AI. */
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'cần đăng nhập' }, { status: 401 });
  await deleteAlert(user.id);
  return NextResponse.json({ ok: true });
}
