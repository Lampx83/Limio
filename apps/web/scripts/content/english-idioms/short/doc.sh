#!/bin/sh
# Phim ngang 1920×1080 → video dọc 1080×1920, chỉ dùng CPU (ffmpeg). Thử đầu tiên 10/12/2026.
#   sh doc.sh <phim.mp4> <nen.png 1080×1920> <thanh.png 1080×10> <số giây của phim> <ra.mp4>
# Phim cắt còn 4:3 ở giữa (bỏ 240 px mỗi mép) đặt ở y=510; thanh vàng chạy theo thời gian ở y=1320.
# nen.png: nền xanh mực, câu đố + thành ngữ ở trên, tranh mực và limio.vn ở dưới (nen.py).
set -eu
ffmpeg -v error -y -loop 1 -framerate 24 -i "$2" -i "$1" -loop 1 -framerate 24 -i "$3" \
  -filter_complex "[1:v]crop=1440:1080:240:0,scale=1080:810:flags=lanczos[v];[0:v][v]overlay=0:510[a];[a][2:v]overlay=x=-1080+1080*t/$4:y=1320[o]" \
  -map "[o]" -map 1:a -c:v libx264 -preset medium -crf 21 -pix_fmt yuv420p -c:a copy -t "$4" -movflags +faststart "$5"
