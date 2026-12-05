#!/usr/bin/env bash
# Xuất khoá English Idioms (chỉ đọc) trên server 224, khi container idiom-attach đang dừng: run-export.sh <tệp ra>
# Biến DB lấy từ container web đang chạy, qua tệp tạm chmod 600, làm rỗng ngay sau khi dùng.
set -euo pipefail
OUT=${1:?thiếu tệp ra}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)   # …/idiom-media
D=/app/apps/web/scripts/content/english-idioms
WEBC=$(docker ps --filter name=feedbackme-web --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"; mv "$ENVF" "/tmp/idiom-env-da-dung-export-$$"' EXIT
docker exec "$WEBC" env | grep -E '^DATABASE_URL=' > "$ENVF"
docker run --rm --network feedbackme_default --env-file "$ENVF" --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$ROOT/english-idioms:$D" --entrypoint sh limio-idiom-media:2 \
  -c "cd /app/apps/web && npx tsx $D/auto/export.ts" > "$OUT"
