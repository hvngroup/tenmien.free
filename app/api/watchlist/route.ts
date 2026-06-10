import { NextResponse } from 'next/server';
import { getCurrentUser } from '../../../src/lib/auth';
import { parseFilter, type ParsedFilter } from '../../../src/lib/ai';
import { createAiWatchlist, deleteWatchlist, setAlertWatchlist } from '../../../src/db/lists';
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

/** Tạo watchlist bằng AI từ mô tả NL. POST { description }. */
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
    const filter = toFeedFilter(await parseFilter(description));
    const label = description.length > 48 ? description.slice(0, 48) + '…' : description;
    const id = await createAiWatchlist(user.id, label, filter);
    return NextResponse.json({ ok: true, id, filter });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'lỗi AI' }, { status: 502 });
  }
}

/** Chọn watchlist nhận email alert. PATCH { id }. */
export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'cần đăng nhập' }, { status: 401 });
  const id = Number((await req.json().catch(() => ({})))?.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: 'id không hợp lệ' }, { status: 400 });
  await setAlertWatchlist(user.id, id);
  return NextResponse.json({ ok: true });
}

/** Xóa watchlist (AI). DELETE { id }. */
export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'cần đăng nhập' }, { status: 401 });
  const id = Number((await req.json().catch(() => ({})))?.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: 'id không hợp lệ' }, { status: 400 });
  await deleteWatchlist(user.id, id);
  return NextResponse.json({ ok: true });
}
