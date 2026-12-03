#!/bin/bash
# Khởi động (lại) các container sinh và gắn media khoá English Idioms trên server 224.
#   start.sh                        cả bốn
#   start.sh gen|audio|video|attach một trong bốn
# attach-idiom-media.ts cạnh tệp này (chép từ apps/web/scripts/) được gắn đè vào container attach.
# Biến DB/S3 lấy từ container web đang chạy, qua tệp tạm chmod 600 xoá ngay sau khi tạo container.
# Gỡ sau khi xong: docker rm -f idiom-gen idiom-audio idiom-video idiom-attach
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
