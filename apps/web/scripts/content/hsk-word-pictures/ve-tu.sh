#!/bin/bash
# Cron trên 224, 15 phút một lượt: vẽ tranh từ vựng HSK còn thiếu (ve_tu.py), rồi gắn tranh đạt vào bài (gan-tranh.ts).
# Chỉ gắn khi có tệp data/hsk<cấp>/GAN (tạo sau khi đã xem mắt lô đầu). Cấp đang làm ghi ở dưới.
set -euo pipefail
R=$(dirname "$(readlink -f "$0")")
LEVEL=1
D=$R/data/hsk$LEVEL
test -s "$D/words.json"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"' EXIT
docker exec "$WEBC" env | grep -E '^LLM_' > "$ENVF"
docker run --rm --name hsk-tranh-tu --network feedbackme_default --env-file "$ENVF" --user "$(id -u):$(id -g)" -e HOME=/h \
  -v "$HOME/.config/vidgen:/h/.config/vidgen:ro" -v "$R:/w" --entrypoint python3 limio-idiom-media:2 -u /w/ve_tu.py "/w/data/hsk$LEVEL"
if [ -e "$D/GAN" ]; then
  bash "$R/run-ts.sh" gan-tranh.ts "$LEVEL" "/w/data/hsk$LEVEL" --apply 2>&1 | grep -E "^(đã gắn|bỏ qua|khối)|Error" || true
fi
