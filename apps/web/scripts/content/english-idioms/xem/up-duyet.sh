#!/bin/bash
# Đăng dữ liệu trang «Duyệt nhanh». Chạy trên 224: bash up-duyet.sh <thư mục ra của duyet_build.py> <upload-duyet.ts>
# Thường không gọi tay: duyet-publish.sh làm cả ba bước (dựng trên 232, chuyển, đăng).
set -euo pipefail
D="$1"
TS="$2"
test -f "$D/duyet.html"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -v proxy | head -1)
SHA=$(docker inspect "$WEBC" --format '{{.Config.Image}}' | sed 's/.*://')
ENVF=$(mktemp)
chmod 600 "$ENVF"
trap ': > "$ENVF"; mv "$ENVF" /tmp/da-dung.env.$$' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_)' > "$ENVF"
docker run --rm --network feedbackme_default -e HOME=/tmp --env-file "$ENVF" -v "$D:/duyet:ro" \
  -v "$TS:/app/apps/web/scripts/upload-duyet.ts:ro" \
  --entrypoint sh "feedbackme/worker:$SHA" -c "cd /app/apps/web && npx tsx scripts/upload-duyet.ts /duyet"
