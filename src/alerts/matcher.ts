import { eq, inArray } from 'drizzle-orm';
import { getDb } from '../db/client';
import { domains, scores, subscriptions, notifications } from '../db/schema';
import { matchesFilter, type DomainFilter, type MatchableDomain } from '../core/filter';
import type { FreedDomainRow } from '../poller/types';

/**
 * Sau khi poll ra domain MỚI → match với mọi watchlist đang bật → xếp notification vào
 * hàng đợi (status=pending). Idempotent nhờ unique(subscription, domain, channel):
 * chạy lại không tạo trùng. Việc GỬI thật (Telegram/email) do sender đọc pending xử lý.
 *
 *   newDomains ─┐
 *               ├─▶ với mỗi (subscription bật × domain): matchesFilter?
 *   subs(bật) ──┘            │ có
 *                            ▼
 *                  insert notifications(pending) ON CONFLICT DO NOTHING
 */
export async function queueAlerts(newDomains: FreedDomainRow[]): Promise<number> {
  if (newDomains.length === 0) return 0;
  const db = getDb();
  const names = newDomains.map((d) => d.domainName);

  // meta + điểm cho các domain mới
  const metaRows = await db
    .select({
      name: domains.name,
      tldType: domains.tldType,
      length: domains.length,
      score: scores.score,
    })
    .from(domains)
    .innerJoin(scores, eq(scores.name, domains.name))
    .where(inArray(domains.name, names));
  const matchable: MatchableDomain[] = metaRows;

  const subs = await db.select().from(subscriptions).where(eq(subscriptions.active, 1));
  if (subs.length === 0) return 0;

  let queued = 0;
  for (const sub of subs) {
    const f = sub.filter as DomainFilter;
    for (const m of matchable) {
      if (!matchesFilter(m, f)) continue;
      for (const channel of sub.channels) {
        const inserted = await db
          .insert(notifications)
          .values({ subscriptionId: sub.id, domainName: m.name, channel, status: 'pending' })
          .onConflictDoNothing()
          .returning({ id: notifications.id });
        queued += inserted.length;
      }
    }
  }
  return queued;
}
