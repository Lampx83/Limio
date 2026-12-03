#!/bin/sh
# Chạy trong container: dựng lại video giải thích bài 2–249 qua Vidgen (giọng thật, sửa kịch bản, có phụ đề), tải về out/w<NNN>.mp4 + .vtt.
# Bài 1 đã gắn sẵn trong khoá. Trạng thái: v2state.json; bản đầu (vstate.json, out/v<NNN>.mp4) giữ nguyên.
cd /app/apps/web/scripts/content/english-idioms/media || exit 1
count() { python3 -c "import json,os;v=json.load(open('v2state.json')) if os.path.exists('v2state.json') else {};print(sum(1 for s in v.values() if s.get('step')=='done'))"; }
while [ "$(count)" -lt 248 ]; do
  python3 -u rerender_videos.py --from 2 --to 249
  echo "$(date -u '+%d/%m %H:%M UTC') hết một lượt: $(count)/248 video"
  sleep 600
done
echo "XONG đủ video"
exec sleep 2147483647
