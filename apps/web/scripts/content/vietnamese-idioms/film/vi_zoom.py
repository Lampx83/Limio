"""Zoom chậm một khung cho phim Vietnamese Idioms, ra đúng 1920×1080 (16:9).

Dùng lại zoom.py của English (không rung) nhưng đổi chiều cao: bản English ra 1920×1038 cho ô hình có dải tên thành ngữ ở trên;
phim bản Việt dựng «tràn khung» (thầy 07/12/2026: «Phim phải giữ ảnh ở tỷ lệ 16 9, đừng đưa chữ vào trên và dưới mà làm ảnh bị crop»;
«Chữ trên tôi nghĩ ko cần, chữ dưới thì đè lên ảnh ok»), khuôn rosie --full kéo ảnh vào ô 1280×720, ảnh 1038 sẽ bị bóp dẹt 4%.

  python3 vi_zoom.py <zoom.py của English> <ảnh> <tiếng.wav> <ra.mp4> <giây im trước> <giây im sau> in|out
"""
import os, sys

zoom_py = sys.argv[1]
sys.path.insert(0, os.path.dirname(zoom_py))
import zoom  # noqa: E402

zoom.OW, zoom.OH = 1920, 1080

if __name__ == "__main__":
    a = sys.argv[2:]
    zoom.main(a[0], a[1], a[2], float(a[3]), float(a[4]), a[5])
