#!/bin/sh
# Chạy trong container: đẩy hết audio còn thiếu lên hàng đợi Vidgen và thu về; lỗi thì 10 phút sau làm lại phần thiếu.
cd /app/apps/web/scripts/content/english-idioms/media || exit 1
until PACE=5 python3 -u gen_audio.py --from 1 --to 249; do
  echo "còn mục thiếu, thử lại sau 10 phút"; sleep 600
done
echo "XONG đủ audio"
exec sleep 2147483647
