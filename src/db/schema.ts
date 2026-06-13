import {
  pgTable,
  text,
  integer,
  timestamp,
  date,
  jsonb,
  bigint,
  boolean,
  serial,
  index,
  uniqueIndex,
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
    /** Trạng thái DNS cập nhật mỗi 30' bởi dns-tick: 'taken' (có DNS) | 'available' (chưa có). */
    dnsStatus: text('dns_status'),
    dnsCheckedAt: timestamp('dns_checked_at', { withTimezone: true }),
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
  /** Tên viết tắt / không phát âm được → loại khỏi feed. */
  isAbbr: boolean('is_abbr').notNull().default(false),
  /** Điểm brandability do AI chấm (0-100), null nếu chưa chấm — dùng rerank top. */
  aiBrandability: integer('ai_brandability'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Cache kết quả phân tích AI (Sonnet) per-domain → khỏi gọi lại API lần sau.
 * Standalone (không FK domains) để dùng được cho cả domain ngoài feed.
 */
export const domainAnalysis = pgTable('domain_analysis', {
  name: text('name').primaryKey(),
  meaning: text('meaning').notNull(),
  brandability: integer('brandability').notNull(),
  industries: jsonb('industries').notNull(), // string[]
  valueEstimate: text('value_estimate').notNull(),
  verdict: text('verdict').notNull(),
  worthBuying: boolean('worth_buying').notNull(),
  model: text('model').notNull(),
  analyzedAt: timestamp('analyzed_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Mốc high-water toàn cục per-table để poll incremental. */
export const pollState = pgTable('poll_state', {
  tableKey: text('table_key').primaryKey(), // 'today' | 'last30'
  maxSourceId: bigint('max_source_id', { mode: 'number' }).notNull().default(0),
  lastPollAt: timestamp('last_poll_at', { withTimezone: true }),
});

// ───────────────────────── Watchlist + Alert (lõi doanh thu) ─────────────────────────

/** User (auth email magic link thêm sau; giờ tối thiểu). */
export const users = pgTable('users', {
  id: text('id').primaryKey(), // uuid/string
  email: text('email').notNull().unique(),
  /** chat_id Telegram nếu user link, để bắn alert qua Telegram. */
  telegramChatId: text('telegram_chat_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Một watchlist: filter (cùng shape với feed) + kênh nhận alert.
 *   filter jsonb = { tld?, minLen?, maxLen?, minScore?, keywords? }
 */
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: text('label').notNull(), // tên watchlist user đặt
    filter: jsonb('filter').notNull(),
    channels: text('channels').array().notNull(), // ['email','telegram']
    active: integer('active').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ userIdx: index('subscriptions_user_idx').on(t.userId) }),
);

/** Danh sách "Yêu thích" của user — bấm ★ trên feed thêm domain vào đây. */
export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    domainName: text('domain_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex('favorites_uniq').on(t.userId, t.domainName),
    userIdx: index('favorites_user_idx').on(t.userId),
  }),
);

/** Cảnh báo AI (CŨ — thay bằng watchlists; giữ định nghĩa để khỏi vỡ migrate). */
export const aiAlerts = pgTable('ai_alerts', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  description: text('description').notNull(),
  filter: jsonb('filter').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
});

export const watchlistType = pgEnum('watchlist_type', ['favorite', 'ai']);

/**
 * Watchlist của user. Mỗi user có 1 cái type='favorite' (mặc định, domain ★ vào `favorites`)
 * + nhiều cái type='ai' (tạo bằng NL → filter). Chỉ 1 cái alert_enabled=1 → nhận email top 10/ngày.
 */
export const watchlists = pgTable(
  'watchlists',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(), // token ngẫu nhiên cho URL (chống đoán)
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    type: watchlistType('type').notNull(),
    filter: jsonb('filter'), // null cho favorite; DomainFilter cho ai
    alertEnabled: integer('alert_enabled').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
  },
  (t) => ({ userIdx: index('watchlists_user_idx').on(t.userId) }),
);

/** Domain đã gửi trong digest của 1 watchlist → tránh gửi lại list y hệt mỗi ngày. */
export const digestSent = pgTable(
  'digest_sent',
  {
    id: serial('id').primaryKey(),
    watchlistId: integer('watchlist_id')
      .notNull()
      .references(() => watchlists.id, { onDelete: 'cascade' }),
    domainName: text('domain_name').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ uniq: uniqueIndex('digest_sent_uniq').on(t.watchlistId, t.domainName) }),
);

// ───────────────────────── Giveaway (mỗi tuần owner tặng 1 domain) ─────────────────────────

/** 1 đợt giveaway: owner tặng 1 domain, user gửi ý tưởng, cuối tuần owner chọn người thắng. */
export const giveaways = pgTable('giveaways', {
  id: serial('id').primaryKey(),
  domainName: text('domain_name').notNull(),
  title: text('title'), // tiêu đề tuỳ chọn; null → dùng domain
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  winnerUserId: text('winner_user_id').references(() => users.id, { onDelete: 'set null' }),
  winnerIdea: text('winner_idea'), // snapshot ý tưởng thắng (giữ kể cả nếu user bị xoá)
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Bài dự thi: 1 user gửi 1 ý tưởng cho 1 giveaway (sửa được tới khi hết hạn). */
export const giveawayEntries = pgTable(
  'giveaway_entries',
  {
    id: serial('id').primaryKey(),
    giveawayId: integer('giveaway_id')
      .notNull()
      .references(() => giveaways.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    idea: text('idea').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ uniq: uniqueIndex('giveaway_entries_uniq').on(t.giveawayId, t.userId) }),
);

/** Upvote ý tưởng dự thi — CHỈ user đăng nhập, 1 vote/user/entry (unique chặn trùng). */
export const giveawayVotes = pgTable(
  'giveaway_votes',
  {
    id: serial('id').primaryKey(),
    entryId: integer('entry_id')
      .notNull()
      .references(() => giveawayEntries.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ uniq: uniqueIndex('giveaway_votes_uniq').on(t.entryId, t.userId) }),
);

export const notifyStatus = pgEnum('notify_status', ['pending', 'sent', 'failed']);

/**
 * Hàng đợi thông báo. Idempotent: unique(subscription_id, domain_name, channel) chặn
 * gửi trùng dù poller/matcher chạy lại.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    subscriptionId: integer('subscription_id')
      .notNull()
      .references(() => subscriptions.id, { onDelete: 'cascade' }),
    domainName: text('domain_name')
      .notNull()
      .references(() => domains.name, { onDelete: 'cascade' }),
    channel: text('channel').notNull(),
    status: notifyStatus('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => ({
    uniq: uniqueIndex('notifications_uniq').on(t.subscriptionId, t.domainName, t.channel),
    pendingIdx: index('notifications_pending_idx').on(t.status),
  }),
);
