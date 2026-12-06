#!/bin/sh
# Chạy trong container trên 224: gửi ảnh nhân vật và ảnh cảnh Vietnamese Idioms lên Vidgen, thu ảnh xong, lặp tới khi đủ 38.
# Chỉ gửi hàng loạt khi có tệp APPROVED cạnh state.json (em tạo sau khi soát ảnh thử); chưa có thì chỉ thu ảnh đã gửi.
cd "$(dirname "$0")/.." || exit 1
count() { python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for v in s.values() if v.get('image')))"; }
while :; do
  if [ -f APPROVED ]; then
    PACE=6 python3 -u vi_media.py chars
    PACE=6 python3 -u vi_media.py scenes
  fi
  python3 -u vi_media.py collect || true
  echo "$(date -u '+%d/%m %H:%M UTC') xong $(count)/38 ảnh"
  [ "$(count)" -ge 38 ] && break
  sleep 300
done
echo "XONG đủ 38 ảnh"
exec sleep 2147483647
