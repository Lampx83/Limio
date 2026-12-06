#!/bin/sh
# Chạy trong container vi-attach trên 224: 30 phút một lượt, gắn ảnh cảnh đã thu về (media/out/sNN.webp) vào bài của khoá nháp.
cd /app/apps/web || exit 1
OUT=scripts/content/vietnamese-idioms/media/out
while :; do
  pnpm exec tsx scripts/content/vietnamese-idioms/media/attach-vi-media.ts --dir "$OUT" 2>&1 | tail -40
  echo "$(date -u '+%d/%m %H:%M UTC') xong một lượt gắn ($(ls $OUT/s??.webp 2>/dev/null | wc -l)/30 ảnh cảnh có sẵn)"
  [ "$(ls $OUT/s??.webp 2>/dev/null | wc -l)" -ge 30 ] && break
  sleep 1800
done
echo "XONG gắn đủ 30 ảnh cảnh"
exec sleep 2147483647
