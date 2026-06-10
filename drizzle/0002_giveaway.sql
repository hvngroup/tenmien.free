-- Giveaway: mỗi tuần owner tặng 1 domain, user gửi ý tưởng, owner chọn người thắng.
-- (áp dụng prod 2026-06-10 qua MCP apply_migration; file này để reproducible.)

CREATE TABLE IF NOT EXISTS giveaways (
  id serial PRIMARY KEY,
  domain_name text NOT NULL,
  title text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  winner_user_id text REFERENCES users(id) ON DELETE SET NULL,
  winner_idea text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS giveaway_entries (
  id serial PRIMARY KEY,
  giveaway_id integer NOT NULL REFERENCES giveaways(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idea text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS giveaway_entries_uniq ON giveaway_entries (giveaway_id, user_id);
CREATE INDEX IF NOT EXISTS giveaway_entries_gid_idx ON giveaway_entries (giveaway_id);
