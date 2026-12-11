#!/bin/bash
# Cron trên 224, 15 phút một lượt (thầy 11/12/2026: «Duyệt, vẽ lại hết»): vẽ lại tranh mực cũ thành cảnh đời thực (ve_lai.py)
# rồi gắn tranh đạt vào bài bằng thay-tranh.ts. Mỗi lần gắn lưu bản cũ ở truoc-<giờ>.json (trả lại: thay-tranh.ts --restore).
set -euo pipefail
ROOT=/home/codelab/services/idiom-media
R=$ROOT/english-idioms
# admin đang cho máy làm giáo trình khác thì lượt này nghỉ
python3 "$R/toi_luot.py" english-idioms pictures || exit 0
D=/app/apps/web/scripts/content/english-idioms
W=$R/media/ve-lai-het
test -s "$W/danh-sach.json"
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"; mv "$ENVF" "/tmp/idiom-env-da-dung-ve-lai-$$"' EXIT
docker exec "$WEBC" env | grep -E '^LLM_' > "$ENVF"
draw() {
  docker run --rm --network feedbackme_default --env-file "$ENVF" --user "$(id -u):$(id -g)" -e HOME=/idiom-home -e NO_QWEN=1 \
    -v "$ROOT/home-gen:/idiom-home" -v "$R:$D" --entrypoint python3 limio-idiom-media:2 -u "$D/auto/ve_lai.py" "$D/media/ve-lai-het" "$@"
}
draw
if [ "$(tr -d '[:space:]' < "$W/cho-gan.json")" != "[]" ]; then
  stamp=$(date +%m%d-%H%M%S)
  cp "$W/cho-gan.json" "$W/gan-$stamp.json"
  # chung khoá với tranh-tu-dong.sh để hai máy không cùng sửa bài một lúc
  out=$(flock -w 900 /tmp/idiom-tranh.lock bash "$R/syllabus/run-ts.sh" thay-tranh.ts "$D/media/ve-lai-het/gan-$stamp.json" \
    --media "$D/media/ve-lai-het" --backup "$D/media/ve-lai-het/truoc-$stamp.json")
  if echo "$out" | grep -q "^xong. Bản cũ lưu"; then
    echo "$out" | grep "tranh →"
    draw --da-gan "$D/media/ve-lai-het/gan-$stamp.json"
  else
    echo "gắn tranh lỗi:"; echo "$out" | tail -8
  fi
fi
