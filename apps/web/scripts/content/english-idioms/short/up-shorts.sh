#!/bin/bash
# Đăng video dọc lên https://limio.vn/shorts. Chạy trên 224: bash up-shorts.sh <thư mục có index.json, *.mp4, *.jpg> [--them]
# --them: chỉ thêm vào danh sách đang có (video/fetch_shorts.py dùng); không có thì thay cả danh sách.
# (cùng cách với xem/up-xem.sh: chạy scripts/upload-shorts.ts trong ảnh worker đúng bản web đang chạy)
set -euo pipefail
D="$1"
MODE="${2:-}"
[ -z "$MODE" ] || [ "$MODE" = "--them" ] || { echo "tham số lạ: $MODE" >&2; exit 2; }
test -f "$D/index.json"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -v proxy | head -1)
SHA=$(docker inspect "$WEBC" --format '{{.Config.Image}}' | sed 's/.*://')
ENVF=$(mktemp)
chmod 600 "$ENVF"
trap ': > "$ENVF"; mv "$ENVF" /tmp/da-dung.env.$$' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_)' > "$ENVF"
docker run --rm --network feedbackme_default -e HOME=/tmp --env-file "$ENVF" -v "$D:/shorts:ro" --entrypoint sh "feedbackme/worker:$SHA" -c "cd /app/apps/web && if [ -n '$MODE' ] && ! grep -q -- '--them' scripts/upload-shorts.ts; then echo 'bản web đang chạy chưa biết --them, chờ deploy' >&2; exit 3; fi && npx tsx scripts/upload-shorts.ts /shorts $MODE"
