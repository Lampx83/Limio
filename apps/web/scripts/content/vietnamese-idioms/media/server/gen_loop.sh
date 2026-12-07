#!/bin/sh
# Chạy trong container trên 224: gửi ảnh nhân vật (chân dung) Vietnamese Idioms lên Vidgen. Từ 07/12 ảnh cảnh lấy từ khung phim Full HD (thầy chọn), không sinh ảnh cảnh riêng nữa.
# (cũ) gửi ảnh nhân vật và ảnh cảnh Vietnamese Idioms lên Vidgen, thu ảnh xong, lặp tới khi đủ 38.
# Chỉ gửi hàng loạt khi có tệp APPROVED cạnh state.json (em tạo sau khi soát ảnh thử); chưa có thì chỉ thu ảnh đã gửi.
cd "$(dirname "$0")/.." || exit 1
count() { python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for k, v in s.items() if k.startswith('char-') and v.get('image')))"; }
while :; do
  if [ -f APPROVED ]; then
    PACE=6 python3 -u vi_media.py chars
  fi
  python3 -u vi_media.py collect || true
  echo "$(date -u '+%d/%m %H:%M UTC') xong $(count)/8 chân dung"
  [ "$(count)" -ge 8 ] && break
  sleep 300
done
echo "XONG đủ 8 chân dung"
exec sleep 2147483647
