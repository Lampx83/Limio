# Video hội thoại HSK dựng từ ảnh (HSK 1–3, 5–9; không đụng HSK 4)

Chạy trên server 224, thư mục `/home/codelab/services/hsk-video/` (mã ở `src/`, `start.sh` ở gốc).

- `export.sql` → `manifest.json`: bài hội thoại chưa có video.
- `render.py`: ảnh cảnh + audio hội thoại + phụ đề Hán, phiên âm, Việt. `LAYOUT` = a (chữ đè ảnh) | b (ảnh trên, chữ dưới).
- `prefetch.ts`: chép media bị cổng bảo vệ (HSK 1 trả 403) vào `cache/`.
- `attach-hsk-dlgvideo.ts`: chỉ đăng khi có tệp `APPROVED` (a|b); ghi tiến độ công khai
  `/api/lesson-media/files/hskstatus-1796400000000-7c1e9a4b52d8f036.txt`. `.ts` chạy trong ảnh worker, được mount vào `apps/web/scripts/`.
- Hoàn tác: ẩn khối video theo `attached/<lesson>.json` (contentItemId).
- Gỡ khi xong: `docker stop hsk-video-render-0 hsk-video-render-1 hsk-video-attach`.
