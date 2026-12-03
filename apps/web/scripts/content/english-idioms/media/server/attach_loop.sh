#!/bin/sh
# Chạy trong container: gắn ảnh (và audio nếu có) vào bài đã đủ 4 ảnh, và video giải thích ngay khi có, trên prod, 30 phút một lượt.
cd /app/apps/web/scripts/content/english-idioms/media || exit 1
count() { python3 -c "import json;s=json.load(open('state.json'));print(sum(1 for n in range(1,250) for i in range(1,5) if s.get(f'l{n:03d}-{i}',{}).get('image')))"; }
audio_count() { python3 -c "import json,os;S=[f'l{n:03d}-{i}' for n in range(1,250) for i in range(1,5)];A=json.load(open('astate.json')) if os.path.exists('astate.json') else {};s=json.load(open('state.json'));print(sum(1 for k in S if s.get(k,{}).get('audio') or A.get(k,{}).get('audio')))"; }
video_count() { python3 -c "import json,os;v=json.load(open('v2state.json')) if os.path.exists('v2state.json') else {};print(sum(1 for n in range(2,246) if v.get(f'{n:03d}',{}).get('step')=='done'))"; }
# bài 246–249 chưa có trên prod (giữ lại vì chưa đủ một chặng) nên chỉ gắn đến bài 245; bài 1 đã có sẵn bộ ảnh + audio của bản mẫu nên không gắn
while :; do
  N=$(count); A=$(audio_count); V=$(video_count)  # đếm trước lượt gắn: thứ đến giữa lượt để lượt sau
  python3 -u attach_batch.py --env prod --from 2 --to 245 --with-video | tee /tmp/pass.log
  ERR=$(grep -c '✘' /tmp/pass.log)
  echo "$(date -u '+%d/%m %H:%M UTC') xong một lượt gắn: $N/996 ảnh, $ERR bài lỗi"
  echo "audio đã có: $A/996 · video bài 2–245: $V/244"
  if [ "$N" -ge 996 ] && [ "$A" -ge 996 ] && [ "$V" -ge 244 ] && [ "$ERR" -eq 0 ] && grep -q 'đã xử lý 244 bài' /tmp/pass.log; then break; fi
  sleep 1800
done
echo "XONG đã gắn ảnh, audio và video cho bài 2–245"
exec sleep 2147483647
