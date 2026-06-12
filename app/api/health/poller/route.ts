import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '../../../../src/db/client';
import { pollState } from '../../../../src/db/schema';
import { notifyOwner } from '../../../../src/alerts/ops';

export const dynamic = 'force-dynamic';

/**
 * Dead-man switch cho poller (A1) — Vercel Cron gọi mỗi ngày (vercel.json).
 * Mac không poll quá 26h (ngủ quên / launchd hỏng / mất điện) → email owner.
 * Khác heartbeat ngoài: chạy trên hạ tầng sẵn có, không cần tài khoản dịch vụ thứ 3.
 * Bảo vệ: nếu CRON_SECRET set thì yêu cầu Bearer khớp (Vercel Cron tự gửi).
 */
const STALE_HOURS = 26;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select({ key: pollState.tableKey, last: pollState.lastPollAt })
    .from(pollState)
    .where(sql`${pollState.tableKey} = 'today'`);
  const last = rows[0]?.last ?? null;
  const ageHours = last ? (Date.now() - last.getTime()) / 3_600_000 : Infinity;
  const stale = ageHours > STALE_HOURS;

  if (stale) {
    await notifyOwner(
      'Poller IM LẶNG quá hạn',
      `<p>Lần poll gần nhất: <b>${last ? last.toISOString() : 'chưa từng'}</b> (${
        Number.isFinite(ageHours) ? ageHours.toFixed(1) : '∞'
      }h trước, ngưỡng ${STALE_HOURS}h).</p>
       <p>Khả năng Mac ngủ/tắt hoặc launchd hỏng. Kiểm tra:
       <code>launchctl list | grep vndrop</code> và <code>pmset -g sched</code>.</p>`,
    );
  }

  return NextResponse.json({
    ok: !stale,
    lastPollAt: last,
    ageHours: Number.isFinite(ageHours) ? Math.round(ageHours * 10) / 10 : null,
    staleThresholdHours: STALE_HOURS,
  });
}
