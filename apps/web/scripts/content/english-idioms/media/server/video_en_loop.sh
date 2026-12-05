#!/bin/sh
# Trong container idiom-video-en: 15 phút một lượt, lấy bộ video tiếng Anh 232 đã gửi qua Vidgen rồi thay vào bài (video/fetch.py).
cd /app/apps/web || exit 1
D=scripts/content/english-idioms/video
while :; do
  python3 $D/fetch.py || echo "$(date -u '+%d/%m %H:%M UTC') lượt thay video chưa xong"
  sleep 900
done
