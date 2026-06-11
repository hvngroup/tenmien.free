#!/bin/bash
# Backfill tầng ≥60: re-run rerank-claude (Sonnet, subscription) tới khi hết domain ≥60 chưa chấm.
# Backoff thông minh: gặp throttle (claude -p exit 1 / lô lỗi) → ngủ 10 phút chờ window reset,
# thay vì hammer. Chạy thành công → ngủ ngắn. Tự dừng khi xong hoặc đủ trần vòng. Dưới caffeinate.
cd /Users/rhum/claude/vndrop || exit 1

count_remaining() {
  bun -e 'import{getDb,closeDb}from"./src/db/client";import{domains,scores}from"./src/db/schema";import{and,eq,isNull,notInArray,gte,sql}from"drizzle-orm";import{CITY_TLDS}from"./src/core/tlds";const r=await getDb().select({n:sql`count(*)::int`}).from(domains).innerJoin(scores,eq(scores.name,domains.name)).where(and(eq(domains.status,"freed"),eq(scores.isAbbr,false),notInArray(domains.tldType,CITY_TLDS),isNull(scores.aiBrandability),gte(scores.score,60)));console.log(r[0].n);await closeDb();process.exit(0)' 2>/dev/null | tail -1
}

THROTTLE_SLEEP=600   # 10 phút khi bị throttle
OK_SLEEP=60          # 1 phút khi chạy ngon
for i in $(seq 1 200); do
  REMAIN=$(count_remaining)
  echo "$(date '+%H:%M:%S') [vòng $i] ≥60 còn lại: ${REMAIN:-?}"
  case "$REMAIN" in
    ''|*[!0-9]*) echo "  (không đọc được count)"; sleep 60; continue ;;
  esac
  if [ "$REMAIN" -le 0 ]; then echo ">>> ≥60 ĐÃ CHẤM XONG sau $((i-1)) vòng <<<"; exit 0; fi

  OUT=$(bun run src/poller/rerank-claude.ts 500 2>&1)
  echo "$OUT" | grep -E 'đã chấm|LỖI|FAIL' | tail -2
  # phát hiện throttle: có dòng FAIL hoặc LỖI → ngủ lâu chờ reset; ngược lại ngủ ngắn
  if echo "$OUT" | grep -qE 'FAIL|LỖI'; then
    echo "  ⚠ throttle/lỗi → ngủ ${THROTTLE_SLEEP}s chờ reset"
    sleep "$THROTTLE_SLEEP"
  else
    sleep "$OK_SLEEP"
  fi
done
echo ">>> đạt trần 200 vòng, dừng (còn: $(count_remaining)) <<<"
