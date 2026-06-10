-- Feed query perf indexes (áp dụng tay trên prod 2026-06-10; file này để reproducible).
-- Không khai báo qua drizzle index() vì là partial index + nulls last + GIN trgm (drizzle khó diễn đạt).

-- 1) Feed mặc định (không lọc): khớp ORDER BY (ai_brandability desc nulls last, score desc)
--    + filter is_abbr=false. Đổi full-sort 15k dòng → index scan + nested loop (~31ms → 3ms).
CREATE INDEX IF NOT EXISTS scores_feed_rank_idx
  ON scores (ai_brandability DESC NULLS LAST, score DESC)
  WHERE is_abbr = false;

-- 2) Search keyword: ilike '%x%' trên domains.name. GIN pg_trgm → bitmap index scan
--    thay vì seq scan toàn bảng (~59ms → 1.7ms cho query nhiều keyword OR).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS domains_name_trgm_idx
  ON domains USING gin (name gin_trgm_ops);
