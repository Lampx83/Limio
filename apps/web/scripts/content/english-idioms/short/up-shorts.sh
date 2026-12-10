#!/bin/bash
# Đăng video dọc lên https://limio.vn/shorts. Chạy trên 224: bash up-shorts.sh <thư mục có index.json, *.mp4, *.jpg>
# (cùng cách với xem/up-xem.sh: chạy scripts/upload-shorts.ts trong ảnh worker đúng bản web đang chạy)
set -euo pipefail
D="$1"
test -f "$D/index.json"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -v proxy | head -1)
SHA=$(docker inspect "$WEBC" --format '{{.Config.Image}}' | sed 's/.*://')
ENVF=$(mktemp)
chmod 600 "$ENVF"
trap ': > "$ENVF"; mv "$ENVF" /tmp/da-dung.env.$$' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_)' > "$ENVF"
docker run --rm --network feedbackme_default -e HOME=/tmp --env-file "$ENVF" -v "$D:/shorts:ro" --entrypoint sh "feedbackme/worker:$SHA" -c "cd /app/apps/web && npx tsx scripts/upload-shorts.ts /shorts"
