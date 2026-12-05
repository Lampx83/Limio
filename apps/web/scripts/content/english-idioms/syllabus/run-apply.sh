#!/usr/bin/env bash
# Chạy apply-syllabus.ts trên server 224, trong container: run-apply.sh [--dry-run | --swap | --unswap]
# Biến DB lấy từ container web đang chạy, qua tệp tạm chmod 600, làm rỗng ngay sau khi dùng.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)   # …/idiom-media
D=/app/apps/web/scripts/content/english-idioms
WEBC=$(docker ps --filter name=feedbackme-web --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"; mv "$ENVF" "/tmp/idiom-env-da-dung-apply-$$"' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|REDIS_URL|S3_[A-Z_]+)=' > "$ENVF"
docker run --rm --network feedbackme_default --env-file "$ENVF" --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$ROOT/english-idioms:$D" --entrypoint sh limio-idiom-media:2 \
  -c "cd /app/apps/web && npx tsx $D/syllabus/apply-syllabus.ts $D/syllabus/prod/manifest.json --state $D/syllabus/prod/state.json $* 2>&1 | grep -v '^npm'; echo xong-lenh"
