# Trang «Tiến độ học liệu» (admin)

Địa chỉ: `/admin/tien-do-hoc-lieu` (chỉ Platform Admin; mục «Tiến độ học liệu» trong menu admin, nhóm Catalog).

Trang theo dõi việc **sinh học liệu cho nhiều môn/khoá**. Mỗi môn là một «dự án» tự đẩy bảng tiến độ của mình lên Redis; trang chỉ hiển thị, không biết gì riêng về môn nào.

## Mô hình dữ liệu

- Khoá Redis: `ops:content-progress:<mã dự án>`; giá trị là JSON kiểu `Project` (xem đầu `apps/web/src/app/admin/tien-do-hoc-lieu/page.tsx`): `id`, `title`, `subtitle`, `updatedAt`, `link`, `stats[]` (ô số liệu), `pipelines[]` (việc đang chạy), `forecast`, `groups[]` (bảng ma trận: cột = công đoạn, hàng = đối tượng như cấp/Chủ đề/bài; mỗi ô `done|partial|todo|na` + chi tiết), `notes[]`.
- Thêm môn mới: chỉ cần ghi một khoá `ops:content-progress:<mã mới>` đúng khuôn trên, không sửa trang.
- Redis chỉ là chỗ chứa bản chụp: số liệu gốc nằm ở thư mục làm việc của từng dự án và script vận hành tính lại được. Mất Redis thì chạy lại script đẩy.

## Dự án HSK bản gốc

Script (ngoài repo): `~/Documents/Limio/hsk-progress/hsk_progress.py` (`--push prod` hoặc `--push local`), đọc thư mục `~/Documents/Limio/hsk*-goc/` và tệp `ops-state.json` (các việc ghi tay: Chủ đề đã nhập thử/có âm thanh/lên Limio, việc đang chạy, dự báo).

Đẩy lên production cần ssh tới server 224 (`ssh limio224`): script chạy `docker exec feedbackme-redis-1 redis-cli -x SET …`.

## Dự án English Idioms Book 1 (từ 07/12/2026)

Khoá Redis `ops:content-progress:english-idioms`. 232 và 224 không gọi nhau được nên đi qua hàng đợi Vidgen:

- **232:** dịch vụ người dùng `idiom-tien-do` chạy `english-idioms/film/tien_do.py --loop`. Cứ 10 phút tính lại bảng (5 bài × khung, clip, ráp phim; 30 phim × 8 ô), gửi việc `idiom-progress` khi bảng đổi hoặc đã 1 giờ chưa gửi. Khung, clip chỉ tính xong khi tệp hiện tại đã qua máy soát (đúng md5), không đếm theo nhật ký worker.
- **224:** cron 10 phút chạy `english-idioms/video/tien_do_224.py` (trong `/home/codelab/services/idiom-media/english-idioms/video`). Lấy bảng mới nhất, điền cột «Lên web» (theo `applied.json`) và «Sách lật» (theo `sach-applied.json`), thêm ô «Book 1 hoàn thành» rồi `docker exec feedbackme-redis-1 redis-cli -x SET`.
- Bảng 232 gửi đã quá 3 giờ thì trang ghi chú ở đầu (dịch vụ 232 có thể đang dừng), không đoán số.
