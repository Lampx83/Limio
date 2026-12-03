#!/bin/sh
# Chạy trong container: gắn ảnh (và audio nếu có) vào bài đã đủ 4 ảnh trên prod, 30 phút một lượt.
cd /app/apps/web/scripts/content/english-idioms/media || exit 1
count() { python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for n in range(1,250) for i in range(1,5) if s.get(f'l{n:03d}-{i}',{}).get('image')))"; }
while :; do
  N=$(count)
  python3 -u attach_batch.py --env prod --from 1 --to 249 | tee /tmp/pass.log
  ERR=$(grep -c '✘' /tmp/pass.log)
  echo "$(date -u '+%d/%m %H:%M UTC') xong một lượt gắn: $N/996 ảnh, $ERR bài lỗi"
  if [ "$N" -ge 996 ] && [ "$ERR" -eq 0 ] && grep -q 'đã xử lý 249 bài' /tmp/pass.log; then break; fi
  sleep 1800
done
echo "XONG đã gắn ảnh cho cả 249 bài"
exec sleep 2147483647
