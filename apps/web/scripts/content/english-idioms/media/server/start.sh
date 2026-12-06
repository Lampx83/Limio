#!/bin/bash
# Khởi động (lại) các container sinh và gắn media khoá English Idioms trên server 224.
#   start.sh                        tất cả
#   start.sh gen|audio|video|attach|en|report|video-en một container
# en: đăng bản tiếng Anh theo auto/memory.json. video-en: thay video bài bằng bộ video tiếng Anh 232 gửi qua Vidgen (video/fetch.py). report: 3 giờ gửi chủ khoá thư tiến độ chung English + Vietnamese (địa chỉ ở $ROOT/report.env, dòng REPORT_TO=…).
# attach-idiom-media.ts cạnh tệp này (chép từ apps/web/scripts/) được gắn đè vào container attach.
# Biến DB/S3 lấy từ container web đang chạy, qua tệp tạm chmod 600 xoá ngay sau khi tạo container.
# Gỡ sau khi xong: docker rm -f idiom-gen idiom-audio idiom-video idiom-attach idiom-en idiom-report idiom-video-en
set -euo pipefail
ROOT=$(cd "$(dirname "$0")" && pwd)
WEBC=$(docker ps --filter name=feedbackme-web --format '{{.Names}}' | head -1)
[ -n "$WEBC" ] || { echo "không thấy container web đang chạy"; exit 1; }
IMG=limio-idiom-media:2
if ! docker image inspect "$IMG" >/dev/null 2>&1; then
  BASE=$(docker images feedbackme/worker --format '{{.Repository}}:{{.Tag}}' | head -1)
  docker build -q -t "$IMG" --build-arg BASE="$BASE" -f "$ROOT/Dockerfile" "$ROOT"
fi
DEST=/app/apps/web/scripts/content/english-idioms
RUN=(docker run -d --restart unless-stopped --network feedbackme_default --user "$(id -u):$(id -g)"
     --log-opt max-size=10m --log-opt max-file=3 -e HOME=/idiom-home -v "$ROOT/english-idioms:$DEST")
what=${1:-all}
if [ "$what" = all ] || [ "$what" = gen ]; then
  docker rm -f idiom-gen >/dev/null 2>&1 || true
  "${RUN[@]}" --name idiom-gen -v "$ROOT/home-gen:/idiom-home" --entrypoint sh "$IMG" "$DEST/server/gen_loop.sh"
fi
for k in audio video; do
  if [ "$what" = all ] || [ "$what" = "$k" ]; then
    docker rm -f "idiom-$k" >/dev/null 2>&1 || true
    "${RUN[@]}" --name "idiom-$k" -v "$ROOT/home-gen:/idiom-home" --entrypoint sh "$IMG" "$DEST/server/${k}_loop.sh"
  fi
done
if [ "$what" = all ] || [ "$what" = attach ]; then
  ENVF=$(umask 077; mktemp); trap 'rm -f "$ENVF"' EXIT
  docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_[A-Z_]+)=' > "$ENVF"
  docker rm -f idiom-attach >/dev/null 2>&1 || true
  "${RUN[@]}" --name idiom-attach --env-file "$ENVF" -v "$ROOT/home-attach:/idiom-home" -v "$ROOT/attach-idiom-media.ts:/app/apps/web/scripts/attach-idiom-media.ts:ro" --entrypoint sh "$IMG" "$DEST/server/attach_loop.sh"
fi
# với env: tên container, thư mục HOME, mẫu biến lấy từ web, tệp lệnh, rồi tham số docker thêm
with_env() {
  local name=$1 home=$2 pattern=$3 script=$4; shift 4
  mkdir -p "$ROOT/$home"
  local envf; envf=$(umask 077; mktemp)
  docker exec "$WEBC" env | grep -E "^($pattern)=" > "$envf" || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  local rc=0
  "${RUN[@]}" --name "$name" --env-file "$envf" "$@" -v "$ROOT/$home:/idiom-home" --entrypoint sh "$IMG" "$DEST/server/$script" || rc=$?
  : > "$envf"; mv "$envf" "/tmp/idiom-env-da-dung-$name"
  return $rc
}
if [ "$what" = all ] || [ "$what" = en ]; then
  with_env idiom-en home-en 'DATABASE_URL|S3_[A-Z_]+' en_loop.sh
fi
if [ "$what" = all ] || [ "$what" = video-en ]; then
  with_env idiom-video-en home-gen 'DATABASE_URL|S3_[A-Z_]+' video_en_loop.sh
fi
if [ "$what" = all ] || [ "$what" = report ]; then
  with_env idiom-report home-gen 'DATABASE_URL|RESEND_API_KEY|EMAIL_FROM|NEXTAUTH_URL' report_loop.sh --env-file "$ROOT/report.env" -v /home/codelab/services/vi-idioms:/vi-idioms:ro
fi
