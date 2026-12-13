#!/bin/bash
# Đưa bản mẫu short vào trang chỉ người dạy xem (/read/english-idioms-xem/duyet/short-mau.html). Chạy trên 224:
#   bash up-mau.sh <thư mục có duyet/short-mau.html (và duyet/*.mp4)>
# Dùng lại xem/upload-duyet.ts: chỉ ghi các tệp trong thư mục đó, không xoá, không đụng trang khác.
set -euo pipefail
D="$1"
HERE=$(cd "$(dirname "$0")" && pwd)
test -f "$D/duyet/short-mau.html"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -v proxy | head -1)
SHA=$(docker inspect "$WEBC" --format '{{.Config.Image}}' | sed 's/.*://')
ENVF=$(mktemp)
chmod 600 "$ENVF"
trap ': > "$ENVF"; mv "$ENVF" /tmp/da-dung.env.$$' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_)' > "$ENVF"
docker run --rm --network feedbackme_default -e HOME=/tmp --env-file "$ENVF" -v "$D:/duyet:ro" \
  -v "$HERE/xem/upload-duyet.ts:/app/apps/web/scripts/upload-duyet.ts:ro" \
  --entrypoint sh "feedbackme/worker:$SHA" -c "cd /app/apps/web && npx tsx scripts/upload-duyet.ts /duyet"
