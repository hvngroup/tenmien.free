import { NextResponse } from 'next/server';
import { getCurrentUser } from '../../../src/lib/auth';
import { parseFilter, type ParsedFilter } from '../../../src/lib/ai';
import { createAiWatchlist, deleteWatchlist, setAlertBySlug, setAlertWatchlist } from '../../../src/db/lists';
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

/** Chỉ giữ các khoá FeedFilter hợp lệ từ input ngoài. */
function sanitizeFilter(raw: any): FeedFilter {
  const f: FeedFilter = {};
  if (Array.isArray(raw?.tld)) f.tld = raw.tld.filter((x: unknown) => typeof x === 'string').slice(0, 20);
  if (Array.isArray(raw?.keywords)) f.keywords = raw.keywords.filter((x: unknown) => typeof x === 'string').slice(0, 30);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  f.minLen = num(raw?.minLen); f.maxLen = num(raw?.maxLen);
  f.minScore = num(raw?.minScore); f.maxScore = num(raw?.maxScore);
  f.minAge = num(raw?.minAge); f.maxAge = num(raw?.maxAge);
  if (raw?.sort === 'age' || raw?.sort === 'newest' || raw?.sort === 'score') f.sort = raw.sort;
  if (raw?.dnsStatus === 'taken' || raw?.dnsStatus === 'available') f.dnsStatus = raw.dnsStatus;
  return f;
}

/**
 * Tạo watchlist. POST { filter, label } (từ kết quả lọc) HOẶC { description } (NL → AI).
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'cần đăng nhập', login: true }, { status: 401 });
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    /* noop */
  }

  // (a) tạo từ filter có sẵn (nút "Theo dõi kết quả lọc" / migrate watchlist ẩn danh)
  if (body?.filter && typeof body.filter === 'object') {
    const filter = sanitizeFilter(body.filter);
    const label = String(body.label || 'Lọc tuỳ chỉnh').slice(0, 80);
    const slug = await createAiWatchlist(user.id, label, filter);
    // alert:true (migrate ẩn danh → digest opt-in 1 bước) — chỉ 1 list/user nhận email
    if (body.alert === true) await setAlertBySlug(user.id, slug);
    return NextResponse.json({ ok: true, slug });
  }

  // (b) tạo từ mô tả NL
  const description = String(body?.description ?? '').trim();
  if (!description || description.length > 300) {
    return NextResponse.json({ error: 'mô tả trống hoặc quá dài' }, { status: 400 });
  }
  try {
    const filter = toFeedFilter(await parseFilter(description));
    const label = description.length > 48 ? description.slice(0, 48) + '…' : description;
    const slug = await createAiWatchlist(user.id, label, filter);
    return NextResponse.json({ ok: true, slug, filter });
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
