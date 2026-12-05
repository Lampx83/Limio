#!/bin/sh
# Trong container idiom-report: 6 giờ gửi chủ khoá một thư tiến độ; mốc lần gửi lưu ra tệp nên khởi động lại không gửi dồn. Khoá xong thì dừng.
cd /app/apps/web || exit 1
D=scripts/content/english-idioms/auto
M=scripts/content/english-idioms/media
while :; do
  last=$(cat $D/report-sent 2>/dev/null || echo 0)
  if [ ! -f $D/report-finished ] && [ $(($(date +%s) - last)) -ge 21600 ]; then
    if python3 $D/report.py $D $M /tmp/report.json && npx tsx $D/send_report.ts /tmp/report.json; then
      date +%s > $D/report-sent
      grep -q '"finished": true' /tmp/report.json && : > $D/report-finished
    else
      echo "$(date -u '+%d/%m %H:%M UTC') gửi thư chưa được, thử lại sau 30 phút"; echo $(($(date +%s) - 19800)) > $D/report-sent
    fi
  fi
  sleep 300
done
