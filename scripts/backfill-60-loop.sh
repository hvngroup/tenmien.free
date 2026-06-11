#!/bin/bash
# Backfill tầng ≥60: re-run rerank-claude (Sonnet, subscription) tới khi hết domain ≥60 chưa chấm.
# Sleep giữa các run để né throttle. Tự dừng khi xong hoặc đủ 60 vòng. Chạy dưới caffeinate.
cd /Users/rhum/claude/vndrop || exit 1
LOG=/tmp/dr/backfill-loop.log

count_remaining() {
  bun -e 'import{getDb,closeDb}from"./src/db/client";import{domains,scores}from"./src/db/schema";import{and,eq,isNull,notInArray,gte,sql}from"drizzle-orm";import{CITY_TLDS}from"./src/core/tlds";const r=await getDb().select({n:sql`count(*)::int`}).from(domains).innerJoin(scores,eq(scores.name,domains.name)).where(and(eq(domains.status,"freed"),eq(scores.isAbbr,false),notInArray(domains.tldType,CITY_TLDS),isNull(scores.aiBrandability),gte(scores.score,60)));console.log(r[0].n);await closeDb();process.exit(0)' 2>/dev/null | tail -1
}

for i in $(seq 1 60); do
  REMAIN=$(count_remaining)
  echo "$(date '+%H:%M:%S') [vòng $i] ≥60 còn lại: ${REMAIN:-?}"
  case "$REMAIN" in
    ''|*[!0-9]*) echo "  (không đọc được count, thử lại sau)"; sleep 60; continue ;;
  esac
  if [ "$REMAIN" -le 0 ]; then echo ">>> ≥60 ĐÃ CHẤM XONG sau $((i-1)) vòng <<<"; exit 0; fi
  bun run src/poller/rerank-claude.ts 500 2>&1 | grep -E 'đã chấm|LỖI|FAIL' | tail -3
  sleep 90
done
echo ">>> đạt trần 60 vòng, dừng (còn: $(count_remaining)) <<<"
