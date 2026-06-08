import {
  pgTable,
  text,
  integer,
  timestamp,
  date,
  jsonb,
  bigint,
  serial,
  index,
  pgEnum,
} from 'drizzle-orm/pg-core';

/**
 * Mô hình dữ liệu (chốt ở /plan-eng-review + outside voice):
 * PK = `name` (trạng thái hiện tại) + bảng `domain_events` (lịch sử free/gone) để
 * track tên drop đi drop lại + tích ground-truth freed→gone speed.
 *
 *   domains 1 ──── n domain_events
 *   domains 1 ──── 1 scores
 *
 *   status:  freed ──▶ aged ──▶ gone
 *            (mới)     (còn trong   (rớt khỏi list = đã đăng ký
 *                       cửa sổ 30d)   hoặc hết cửa sổ)
 *   chỉ chuyển → freed (sự kiện free mới) mới trigger alert.
 */

export const domainStatus = pgEnum('domain_status', ['freed', 'aged', 'gone']);
export const eventType = pgEnum('event_type', ['freed', 'gone']);

export const domains = pgTable(
  'domains',
  {
    name: text('name').primaryKey(), // vd "thach.com.vn"
    label: text('label').notNull(), // nhãn không đuôi, vd "thach" → lọc độ dài
    tldType: text('tld_type').notNull(), // sld, vd "com.vn" → lọc đuôi
    length: integer('length').notNull(), // độ dài nhãn (parse sẵn để lọc nhanh)
    ageYears: integer('age_years').notNull(),
    status: domainStatus('status').notNull().default('freed'),
    /** id mới nhất từ nguồn (high-water mark per-domain). */
    sourceId: bigint('source_id', { mode: 'number' }).notNull(),
    firstSeen: timestamp('first_seen', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    freedAt: timestamp('freed_at', { withTimezone: true }),
  },
  (t) => ({
    statusScoreIdx: index('domains_status_idx').on(t.status),
    tldLenIdx: index('domains_tld_len_idx').on(t.tldType, t.length),
  }),
);

export const domainEvents = pgTable(
  'domain_events',
  {
    id: serial('id').primaryKey(),
    name: text('name')
      .notNull()
      .references(() => domains.name, { onDelete: 'cascade' }),
    eventType: eventType('event_type').notNull(),
    revokeDate: date('revoke_date'),
    sourceId: bigint('source_id', { mode: 'number' }),
    seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    nameIdx: index('domain_events_name_idx').on(t.name),
  }),
);

export const scores = pgTable('scores', {
  name: text('name')
    .primaryKey()
    .references(() => domains.name, { onDelete: 'cascade' }),
  score: integer('score').notNull(),
  scoreVersion: integer('score_version').notNull(),
  reasons: jsonb('reasons').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Mốc high-water toàn cục per-table để poll incremental. */
export const pollState = pgTable('poll_state', {
  tableKey: text('table_key').primaryKey(), // 'today' | 'last30'
  maxSourceId: bigint('max_source_id', { mode: 'number' }).notNull().default(0),
  lastPollAt: timestamp('last_poll_at', { withTimezone: true }),
});
