#!/bin/sh
# Dựng các bài còn thiếu; hết thì ngủ rồi quét lại (bài lỗi được thử lại). Tham số: phần i/n.
cd /w
while true; do
  L=$(cat LAYOUT 2>/dev/null || echo b)
  python3 -u src/render.py manifest.json "out/$L" --cache cache --layout "$L" --shard "$1"
  sleep 900
done
