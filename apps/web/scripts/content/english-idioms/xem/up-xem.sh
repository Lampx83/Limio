#!/bin/bash
# Đăng trang «Mỗi thành ngữ có gì» lên /read/english-idioms-xem. Chạy trên 224: bash up-xem.sh <thư mục có xem.html, d/, m/>
# (cùng đường với up-sach.sh nhưng sách khác; trang chỉ người dạy khoá mở được, xem src/lib/books.ts staffOnly)
set -euo pipefail
D="$1"
test -f "$D/xem.html"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -v proxy | head -1)
SHA=$(docker inspect "$WEBC" --format '{{.Config.Image}}' | sed 's/.*://')
ENVF=$(mktemp)
chmod 600 "$ENVF"
trap ': > "$ENVF"; mv "$ENVF" /tmp/da-dung.env.$$' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_)' > "$ENVF"
docker run --rm --network feedbackme_default -e HOME=/tmp --env-file "$ENVF" -v "$D:/book:ro" --entrypoint sh "feedbackme/worker:$SHA" -c "cd /app/apps/web && npx tsx scripts/upload-book.ts english-idioms-xem /book"
