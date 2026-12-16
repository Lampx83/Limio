#!/bin/bash
# usage: run-ts.sh <script.ts> args… — chạy script trong thư mục này bằng ảnh worker, với env DB/S3 của web; thư mục này là /w
cd "$(dirname "$(readlink -f "$0")")"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
IMG=$(docker inspect --format '{{.Config.Image}}' "$WEBC")
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"' EXIT
docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_[A-Z_]+)=' > "$ENVF"
S=$1; shift
docker run --rm --network feedbackme_default --user "$(id -u):$(id -g)" --env-file "$ENVF" -e HOME=/tmp -v "$PWD:/w" \
  -v "$PWD/$S:/app/apps/web/scripts/$S:ro" -w /app/apps/web --entrypoint node_modules/.bin/tsx "feedbackme/worker:${IMG##*:}" "scripts/$S" "$@"
