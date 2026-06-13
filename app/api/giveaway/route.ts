import { NextResponse } from 'next/server';
import { getCurrentUser, isBuyOwner } from '../../../src/lib/auth';
import { getActiveGiveaway, createGiveaway, updateGiveaway, deleteGiveaway, enterGiveaway, pickWinner, toggleVote, getEntryMeta } from '../../../src/db/giveaway';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Giveaway API. POST {action}:
 *  - 'enter'  (user đăng nhập): gửi/sửa ý tưởng cho giveaway đang mở.
 *  - 'create' (owner): tạo giveaway mới {domainName, endsAt, title?}.
 *  - 'winner' (owner): chọn người thắng {giveawayId, userId}.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Yêu cầu không hợp lệ' }, { status: 400 });
  }
  const action = String(body.action ?? '');

  // ---- user: gửi ý tưởng ----
  if (action === 'enter') {
    if (!user) return NextResponse.json({ error: 'Cần đăng nhập' }, { status: 401 });
    const idea = String(body.idea ?? '').trim();
    if (idea.length < 10) return NextResponse.json({ error: 'Ý tưởng quá ngắn (≥10 ký tự)' }, { status: 400 });
    if (idea.length > 2000) return NextResponse.json({ error: 'Ý tưởng quá dài (≤2000 ký tự)' }, { status: 400 });
    const active = await getActiveGiveaway();
    if (!active || active.id !== Number(body.giveawayId)) {
      return NextResponse.json({ error: 'Giveaway không còn nhận bài' }, { status: 400 });
    }
    if (!active.isOpen) return NextResponse.json({ error: 'Đã hết hạn nộp bài tuần này' }, { status: 400 });
    await enterGiveaway(active.id, user.id, idea);
    return NextResponse.json({ ok: true });
  }

  // ---- user: upvote ý tưởng (chỉ đăng nhập) ----
  if (action === 'vote') {
    if (!user) return NextResponse.json({ error: 'Cần đăng nhập để vote', login: true }, { status: 401 });
    const entryId = Number(body.entryId);
    if (!Number.isFinite(entryId)) return NextResponse.json({ error: 'Thiếu entry' }, { status: 400 });
    const meta = await getEntryMeta(entryId);
    if (!meta) return NextResponse.json({ error: 'Không tìm thấy ý tưởng' }, { status: 404 });
    if (meta.ownerId === user.id) return NextResponse.json({ error: 'Không thể vote bài của chính mình' }, { status: 400 });
    const active = await getActiveGiveaway();
    if (!active || active.id !== meta.giveawayId || !active.isOpen) {
      return NextResponse.json({ error: 'Giveaway đã đóng' }, { status: 400 });
    }
    const r = await toggleVote(entryId, user.id);
    return NextResponse.json({ ok: true, ...r });
  }

  // ---- owner only ----
  if (!isBuyOwner(user?.email)) return NextResponse.json({ error: 'Không có quyền' }, { status: 403 });

  if (action === 'create') {
    const domainName = String(body.domainName ?? '').trim().toLowerCase();
    if (!domainName || !domainName.includes('.')) {
      return NextResponse.json({ error: 'Domain không hợp lệ' }, { status: 400 });
    }
    const endsAt = new Date(String(body.endsAt ?? ''));
    if (Number.isNaN(endsAt.getTime())) return NextResponse.json({ error: 'Ngày kết thúc không hợp lệ' }, { status: 400 });
    const title = body.title ? String(body.title).trim() : null;
    const id = await createGiveaway({ domainName, title, endsAt });
    return NextResponse.json({ ok: true, id });
  }

  if (action === 'update') {
    const id = Number(body.giveawayId);
    if (!Number.isFinite(id)) return NextResponse.json({ error: 'Thiếu giveaway' }, { status: 400 });
    let domainName: string | undefined;
    if (body.domainName != null) {
      domainName = String(body.domainName).trim().toLowerCase();
      if (!domainName || !domainName.includes('.')) return NextResponse.json({ error: 'Domain không hợp lệ' }, { status: 400 });
    }
    const title = body.title !== undefined ? (String(body.title).trim() || null) : undefined;
    let endsAt: Date | undefined;
    if (body.endsAt != null) {
      endsAt = new Date(String(body.endsAt));
      if (Number.isNaN(endsAt.getTime())) return NextResponse.json({ error: 'Ngày kết thúc không hợp lệ' }, { status: 400 });
    }
    await updateGiveaway(id, { domainName, title, endsAt });
    return NextResponse.json({ ok: true });
  }

  if (action === 'delete') {
    const id = Number(body.giveawayId);
    if (!Number.isFinite(id)) return NextResponse.json({ error: 'Thiếu giveaway' }, { status: 400 });
    await deleteGiveaway(id);
    return NextResponse.json({ ok: true });
  }

  if (action === 'winner') {
    const giveawayId = Number(body.giveawayId);
    const winnerUserId = String(body.userId ?? '');
    if (!Number.isFinite(giveawayId) || !winnerUserId) {
      return NextResponse.json({ error: 'Thiếu tham số' }, { status: 400 });
    }
    const ok = await pickWinner(giveawayId, winnerUserId);
    if (!ok) return NextResponse.json({ error: 'User chưa có bài dự thi' }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Action không hợp lệ' }, { status: 400 });
}
