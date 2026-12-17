#!/bin/bash
# Cron trên 224, 15 phút một lượt (thầy 10/12/2026: tranh mực, tiếng đọc tự chạy): thành ngữ nào của khoá English Idioms
# còn thiếu thì vẽ / đọc (ve_tranh.py, tranh phải qua máy soát) rồi gắn vào bài bằng attach-idiom-media.ts.
set -euo pipefail
ROOT=/home/codelab/services/idiom-media
R=$ROOT/english-idioms
D=/app/apps/web/scripts/content/english-idioms
W=$R/media/tranh-tu-dong
mkdir -p "$W"
# Nhịp: mỗi lượt chạy ghi «<giây> <việc>» vào $W/nhip, kể cả lượt nghỉ. Trang tiến độ đọc tệp này để biết máy còn sống
# (nhật ký chỉ ghi khi có lượt vẽ thật, nên không chứng minh được máy sống). 17/12/2026: thầy hỏi «tự chạy mà không biết có đang chạy không».
nhip() { printf '%s %s\n' "$(date +%s)" "$1" > "$W/nhip.tmp" && mv "$W/nhip.tmp" "$W/nhip"; }
nhip "bắt đầu"
# admin đang cho máy làm giáo trình khác thì lượt này nghỉ
python3 "$R/toi_luot.py" english-idioms pictures audio || { nhip "nghỉ: admin chưa cho làm tranh, tiếng đọc"; exit 0; }
bash "$R/syllabus/run-ts.sh" auto/thieu-media.ts "$D/media/tranh-tu-dong/thieu.json"
test -s "$W/thieu.json"
# đợt vẽ tay Book 34–35 còn chạy thì chừa các bài đó ra, kẻo vẽ hai lần
if docker ps --format '{{.Names}}' | grep -qx idiom-b34; then
  python3 - "$W/thieu.json" "$R/syllabus/state-b34.json" <<'PY'
import json, sys
wanted, busy = json.load(open(sys.argv[1])), set(json.load(open(sys.argv[2]))["lessons"].values())
json.dump([w for w in wanted if w["lessonId"] not in busy], open(sys.argv[1], "w"), ensure_ascii=False)
PY
fi
WEBC=$(docker ps --filter name=feedbackme-web- --format '{{.Names}}' | grep -E 'web-[0-9]+$' | head -1)
ENVF=$(umask 077; mktemp)
trap ': > "$ENVF"; mv "$ENVF" "/tmp/idiom-env-da-dung-tranh-$$"' EXIT
docker exec "$WEBC" env | grep -E '^LLM_' > "$ENVF"
docker run --rm --network feedbackme_default --env-file "$ENVF" --user "$(id -u):$(id -g)" -e HOME=/idiom-home -e NO_QWEN=1 \
  -v "$ROOT/home-gen:/idiom-home" -v "$R:$D" --entrypoint python3 limio-idiom-media:2 -u "$D/auto/ve_tranh.py" "$D/media/tranh-tu-dong"
for plan in "$W"/plan-*.json; do
  [ -e "$plan" ] || continue
  id=$(basename "$plan" .json); id=${id#plan-}
  out=$(bash "$R/syllabus/run-ts.sh" ../../attach-idiom-media.ts --course english-idioms --lesson-id "$id" \
    --dir "$D/media/tranh-tu-dong" --plan "$D/media/tranh-tu-dong/plan-$id.json")
  echo "$out" | grep -q "✔ sửa khối\|đã có" || { echo "gắn bài $id lỗi:"; echo "$out" | tail -8; }
done
nhip "xong"
