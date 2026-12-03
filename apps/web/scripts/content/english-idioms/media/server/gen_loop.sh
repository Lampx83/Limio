#!/bin/sh
# Chạy trong container: gửi ảnh còn thiếu lên Vidgen theo thứ tự bài, thu ảnh xong, lặp tới khi đủ 996.
cd /app/apps/web/scripts/content/english-idioms/media || exit 1
count() { python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for n in range(1,250) for i in range(1,5) if s.get(f'l{n:03d}-{i}',{}).get('image')))"; }
while :; do
  [ "$(count)" -ge 996 ] && break
  PACE=6 NO_QWEN=1 python3 -u gen_media.py --src combined.json --from 1 --to 249 --image-only
  echo "$(date -u '+%d/%m %H:%M UTC') hết một lượt: $(count)/996 ảnh"
  [ "$(count)" -ge 996 ] && break
  sleep 120
done
echo "XONG đủ 996 ảnh"
exec sleep 2147483647
