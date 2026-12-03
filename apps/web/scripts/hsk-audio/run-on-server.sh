#!/bin/bash
# chạy script gắn audio trong một container worker dùng một lần (đúng mã + Prisma của bản đang chạy). usage: run.sh <script.ts> <args…>
set -euo pipefail
D=/home/codelab/services/hsk-audio
IMG=$(docker inspect -f '{{.Config.Image}}' feedbackme-worker-1)
ENVF=$(mktemp); chmod 600 "$ENVF"; trap 'rm -f "$ENVF"' EXIT
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' feedbackme-web-5 | grep -E '^(DATABASE_URL|S3_[A-Z_]+|STORAGE_LEDGER)=' | grep -vE '=$' > "$ENVF"
S=$1; shift
docker run --rm --name hsk-audio-attach --network feedbackme_default --user "$(id -u):$(id -g)" -e HOME=/tmp --env-file "$ENVF" --memory 1g --cpus 2 \
  -v "$D:/work" -v "$D/scripts/$S:/app/apps/web/scripts/$S:ro" -w /app/apps/web --entrypoint /app/apps/web/node_modules/.bin/tsx "$IMG" "scripts/$S" "$@"
