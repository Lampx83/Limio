#!/usr/bin/env bash
# Thay các bản web mà lúc nào cũng có bản đang trả lời:
#   1. bật thêm đủ số bản mới bên cạnh bản cũ (bản cũ không bị đụng),
#   2. đợi MỌI bản mới trả /api/health 200,
#   3. đợi web-proxy thấy bản mới, rồi dừng và gỡ bản cũ.
# Bản mới không khoẻ thì gỡ chúng và báo lỗi; bản cũ vẫn phục vụ.
#
# Giới hạn: web-proxy chuyển yêu cầu tới bản mới ngay khi nó mở cổng, trước khi script
# kiểm xong. Bản không mở được cổng thì không nhận gì; bản mở được cổng mà /api/health
# lỗi liền BAD_LIMIT lần (chừng nửa phút) thì bị gỡ, không đợi hết READY_TIMEOUT.
# Trong lúc hai bản cùng chạy, một trang vừa lấy từ bản này có thể xin tệp tĩnh ở bản kia.
#
# Cần: ENV_FILE, COMPOSE_FILE. Tuỳ chọn: WEB_REPLICAS (3), READY_TIMEOUT (giây, 180),
# SETTLE (giây chờ web-proxy tra lại tên "web", 5 — phải lớn hơn "refresh" trong Caddyfile),
# WEB_LOG_DIR (nơi giữ nhật ký bản cũ, mặc định ~/feedbackme-logs).
set -euo pipefail

: "${ENV_FILE:?}" "${COMPOSE_FILE:?}"
REPLICAS="${WEB_REPLICAS:-3}"
READY_TIMEOUT="${READY_TIMEOUT:-180}"
BAD_LIMIT="${BAD_LIMIT:-10}"
SETTLE="${SETTLE:-5}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
read_env() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '"' || true; }
HEALTH="http://127.0.0.1:3000$(read_env NEXT_PUBLIC_BASE_PATH)/api/health"

# 0 = khoẻ; 3 = mở cổng rồi nhưng trả lỗi; khác = chưa gọi được
probe() {
  docker exec "$1" node -e 'fetch(process.argv[1], { signal: AbortSignal.timeout(4000) }).then((r) => process.exit(r.ok ? 0 : 3), () => process.exit(1))' "$HEALTH" >/dev/null 2>&1
}

# Gỡ container là mất luôn nhật ký của nó, nên lưu lại trước (mỗi bản vài chục KB) để còn tra lỗi của các ngày trước.
# Lưu hỏng thì chỉ cảnh báo, không làm đứt deploy.
save_logs() (
  local dir="${WEB_LOG_DIR:-$HOME/feedbackme-logs}" id
  umask 077 # nhật ký có thể chứa thông tin người dùng
  mkdir -p "$dir" && for id in "$@"; do
    docker logs "$id" 2>&1 | gzip > "$dir/web-$(date +%Y%m%d-%H%M%S)-${id:0:12}.log.gz" || return 1
  done
)

give_up() { # $1 = bản hỏng, $2 = lý do
  echo "::error::bản web mới ${1:0:12} $2 — gỡ bản mới, giữ bản cũ" >&2
  docker logs --tail=200 "$1" >&2 || true
  # dừng êm để yêu cầu đang dở trên bản mới vẫn được trả lời
  # shellcheck disable=SC2086
  docker stop -t 30 $new >/dev/null
  # shellcheck disable=SC2086
  docker rm $new >/dev/null
  exit 1
}

old=$(compose ps -a -q web)
count=$(grep -c . <<<"$old" || true)
echo "đang có $count bản web, bật thêm $REPLICAS bản mới"
compose up -d --no-deps --no-build --no-recreate --scale "web=$((count + REPLICAS))" web
new=$(comm -13 <(sort <<<"$old") <(compose ps -a -q web | sort) | grep . || true)
if [ "$(grep -c . <<<"$new" || true)" -ne "$REPLICAS" ]; then
  echo "::error::không tạo đủ $REPLICAS bản web mới" >&2
  exit 1
fi

deadline=$((SECONDS + READY_TIMEOUT))
for id in $new; do
  bad=0
  while true; do
    code=0
    probe "$id" || code=$?
    [ "$code" -eq 0 ] && break
    if [ "$code" -eq 3 ]; then bad=$((bad + 1)); else bad=0; fi
    [ "$bad" -lt "$BAD_LIMIT" ] || give_up "$id" "trả lỗi ở /api/health $bad lần liền"
    [ "$SECONDS" -lt "$deadline" ] || give_up "$id" "chưa trả 200 ở /api/health sau ${READY_TIMEOUT}s"
    sleep 2
  done
  echo "bản mới ${id:0:12} sẵn sàng"
done

if [ -n "$old" ]; then
  sleep "$SETTLE"
  # SIGTERM: Next ngừng nhận kết nối mới và trả nốt yêu cầu đang dở (tối đa 30s).
  # shellcheck disable=SC2086
  docker stop -t 30 $old >/dev/null
  # shellcheck disable=SC2086
  save_logs $old || echo "::warning::không lưu được nhật ký bản web cũ" >&2
  # shellcheck disable=SC2086
  docker rm $old >/dev/null
  echo "đã gỡ $count bản web cũ"
fi
