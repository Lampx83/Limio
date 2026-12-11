#!/bin/bash
# Cron trên 224, 15 phút một lượt: vẽ tranh, thu giọng cho thẻ từ vựng Tiếng Anh 6 (make_media.py) rồi gắn tệp mới vào khoá
# (add-cards.ts). Mã chép ở $ROOT/code (giữ nguyên cây apps/web/scripts/content), kết quả ở $ROOT/work, xem $ROOT/work/status.txt.
#
# Thầy 11/12/2026: mỗi lúc chỉ một khoá được chạy máy (trước mắt English Idioms). Máy chỉ vẽ/thu khi có tệp $ROOT/duoc-chay;
# sẽ thay bằng cấu hình chọn khoá chung trên trang «Học liệu». Gắn tệp đã làm sẵn vào khoá thì lúc nào cũng được.
# Chưa cài cron. Khi được chọn:
#
#   */15 * * * * flock -n /tmp/english6-the.lock bash /home/codelab/services/english6-media/the/code/tieng-anh-6/the/chay.sh >> /home/codelab/services/english6-media/the/chay.log 2>&1
set -euo pipefail
ROOT=/home/codelab/services/english6-media/the
W=$ROOT/work
mkdir -p "$W/media"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
IMG=$(docker inspect --format '{{.Config.Image}}' "$WEBC")
LLMF=$ROOT/.env-llm
DBF=$ROOT/.env-db
(umask 077; : > "$LLMF"; : > "$DBF")
trap ': > "$LLMF"; : > "$DBF"' EXIT

if [ -e "$ROOT/duoc-chay" ]; then
  docker exec "$WEBC" env | grep -E '^LLM_' > "$LLMF"
  docker run --rm --network feedbackme_default --env-file "$LLMF" --user "$(id -u):$(id -g)" -e HOME=/h -e PYTHONDONTWRITEBYTECODE=1 \
    -v /home/codelab/.config/vidgen:/h/.config/vidgen:ro -v "$ROOT/code:/code:ro" -v "$W:/work" \
    --entrypoint python3 limio-idiom-media:2 -u /code/tieng-anh-6/the/make_media.py /work
else
  echo "$(date -u '+%d/%m %H:%M UTC') không vẽ, không thu: khoá này chưa được chọn chạy máy"
fi

# Gắn vào khoá khi có tệp mới kể từ lần gắn trước.
if [ ! -e "$W/da-gan" ] || [ -n "$(find "$W/media" -type f -newer "$W/da-gan" -print -quit)" ]; then
  touch "$W/dang-gan"
  docker exec "$WEBC" env | grep -E '^(DATABASE_URL|REDIS_URL|S3_[A-Z_]+)=' > "$DBF"
  docker run --rm --network feedbackme_default --env-file "$DBF" --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$W:/w" \
    -w /app/apps/web --entrypoint node_modules/.bin/tsx "feedbackme/worker:${IMG##*:}" \
    scripts/content/tieng-anh-6/the/add-cards.ts --dir /w --apply
  mv "$W/dang-gan" "$W/da-gan"   # mốc lấy lúc bắt đầu gắn, tệp ra trong khi gắn sẽ được gắn lượt sau
fi
