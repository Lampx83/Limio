#!/bin/sh
# Chạy trong container: gắn ảnh và audio đã sinh xong vào bài của đề cương 6 cụm (theo mã thành ngữ), trên prod, 30 phút một lượt.
cd /app/apps/web/scripts/content/english-idioms/syllabus || exit 1
while :; do
  python3 -u attach_new.py | tee /tmp/pass.log
  echo "$(date -u '+%d/%m %H:%M UTC') xong một lượt gắn"
  if grep -q 'mục có ảnh 996/996, có audio 996/996' /tmp/pass.log; then break; fi
  sleep 1800
done
echo "XONG đủ ảnh và audio cho đề cương mới"
exec sleep 2147483647
