#!/bin/bash
# Khởi động (lại) bộ dựng và đăng video hội thoại HSK trên server 224.  start.sh [render|attach|all]
# Duyệt đăng: echo b > APPROVED (hoặc a). Tạm dừng đăng: mv APPROVED APPROVED.tam-dung
# Gỡ khi xong: docker stop hsk-video-render-0 hsk-video-render-1 hsk-video-attach
set -euo pipefail
R=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$R/out" "$R/cache" "$R/attached" "$R/logs"
what=${1:-all}
gỡ() { if docker inspect "$1" >/dev/null 2>&1; then docker stop "$1" >/dev/null; docker rename "$1" "$1-cu-$(date +%s)"; docker update --restart no "$1-cu-$(date +%s)" >/dev/null 2>&1 || true; fi; }
RUN=(docker run -d --restart unless-stopped --network feedbackme_default --user "$(id -u):$(id -g)" --log-opt max-size=10m --log-opt max-file=3)
if [ "$what" = all ] || [ "$what" = render ]; then
  for i in 0 1; do
    gỡ "hsk-video-render-$i"
    "${RUN[@]}" --name "hsk-video-render-$i" --cpus 1.8 --cpu-shares 256 -e MEDIA_BASE=http://feedbackme-web-proxy-1 -v "$R:/w" -w /w limio-hsk-video:1 sh src/render_loop.sh "$i/2"
  done
fi
if [ "$what" = all ] || [ "$what" = attach ]; then
  WEBC=$(docker ps --filter name=feedbackme-web --format '{{.Names}}' | grep -v proxy | head -1)
  [ -n "$WEBC" ] || { echo "không thấy container web"; exit 1; }
  TAG=$(docker inspect --format '{{.Config.Image}}' "$WEBC" | sed 's/.*://')
  ENVF=$(umask 077; mktemp); docker exec "$WEBC" env | grep -E '^(DATABASE_URL|S3_[A-Z_]+)=' > "$ENVF"
  gỡ hsk-video-attach
  "${RUN[@]}" --name hsk-video-attach --cpus 1 --env-file "$ENVF" -e HOME=/tmp -v "$R:/w" \
    -v "$R/src/attach-hsk-dlgvideo.ts:/app/apps/web/scripts/attach-hsk-dlgvideo.ts:ro" --entrypoint sh "feedbackme/worker:$TAG" /w/src/attach_loop.sh
  : > "$ENVF"
fi
docker ps --filter name=hsk-video- --format '{{.Names}} {{.Status}}'
