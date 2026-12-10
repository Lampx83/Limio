#!/usr/bin/env bash
# Chạy một tệp .ts của thư mục english-idioms trong container trên 224: run-ts.sh <tệp tính từ english-idioms> <tham số…> Biến DB/S3 lấy từ web đang chạy, qua tệp tạm chmod 600, làm rỗng ngay sau khi dùng.
set -euo pipefail
ROOT=/home/codelab/services/idiom-media
D=/app/apps/web/scripts/content/english-idioms
WEBC=$(docker ps --filter name=feedbackme-web --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"; mv "$ENVF" "/tmp/idiom-env-da-dung-ts-$$"' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|REDIS_URL|S3_[A-Z_]+)=' > "$ENVF"
docker run --rm --network feedbackme_default --env-file "$ENVF" --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$ROOT/english-idioms:$D" -v "$ROOT/attach-idiom-media.ts:/app/apps/web/scripts/attach-idiom-media.ts:ro" --entrypoint sh limio-idiom-media:2 \
  -c "cd /app/apps/web && npx tsx $D/$* 2>&1 | grep -v '^npm'; echo xong-lenh"
