#!/bin/bash
# Khởi động container vi-attach: gắn ảnh cảnh Vietnamese Idioms vào khoá nháp trên prod, 30 phút một lượt. Gỡ khi xong: docker rm -f vi-attach
# Biến DB/S3 lấy từ container web, qua tệp tạm chmod 600 xoá ngay sau khi tạo container.
set -euo pipefail
ROOT=/home/codelab/services/vi-idioms
IMG=limio-idiom-media:2
DEST=/app/apps/web/scripts/content/vietnamese-idioms
WEBC=$(docker ps --filter name=feedbackme-web --format "{{.Names}}" | grep -v proxy | head -1)
ENVF=$(umask 077; mktemp)
docker exec "$WEBC" env | grep -E "^(DATABASE_URL|S3_[A-Z_]+)=" > "$ENVF"
docker rm -f vi-attach >/dev/null 2>&1 || true
docker run -d --name vi-attach --restart unless-stopped --network feedbackme_default --user "$(id -u):$(id -g)" \
  --log-opt max-size=10m --log-opt max-file=3 -e HOME=/idiom-home --env-file "$ENVF" \
  -v "$ROOT/vietnamese-idioms:$DEST" -v /home/codelab/services/idiom-media/home-attach:/idiom-home \
  --entrypoint sh "$IMG" "$DEST/media/server/attach_loop.sh"
: > "$ENVF"; mv "$ENVF" /tmp/vi-attach-env-da-dung
