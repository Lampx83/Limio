#!/bin/sh
# Trong container idiom-en: chụp khoá đang chạy, dựng thay đổi theo bộ nhớ dịch (auto/memory.json) rồi đăng phần đã đủ chữ, 30 phút một lượt.
cd /app/apps/web || exit 1
D=scripts/content/english-idioms/auto
while :; do
  if [ -f $D/memory.json ] \
    && npx tsx $D/export.ts > /tmp/dump.json \
    && python3 $D/course.py /tmp/dump.json $D/memory.json /tmp/changes.json $D/videos-vi.json \
    && npx tsx $D/apply_auto.ts /tmp/changes.json --backup $D/backups --status $D/apply-status.json; then
    sleep 1800
  else
    echo "$(date -u '+%d/%m %H:%M UTC') lượt đăng chưa chạy được (lỗi hoặc chưa có bộ nhớ dịch)"; sleep 600
  fi
done
