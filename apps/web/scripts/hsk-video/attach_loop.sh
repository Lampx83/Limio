#!/bin/sh
# 15 phút một lượt: đăng video (nếu đã duyệt) và ghi tiến độ.
cd /app/apps/web
while true; do
  node_modules/.bin/tsx scripts/attach-hsk-dlgvideo.ts /w 2>&1
  sleep 900
done
