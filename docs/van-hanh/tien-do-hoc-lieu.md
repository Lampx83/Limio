# Trang «Tiến độ học liệu» (admin)

## Từ 11/12/2026: một trang «Học liệu» cho bốn giáo trình

Địa chỉ `/admin/tien-do-hoc-lieu` (trang `/admin/thanh-phan-hoc-lieu` cũ chuyển về đây). Chọn giáo trình bằng `?khoa=` (`hsk`, `english-global`, `english-idioms`, `vietnamese-idioms`), `&xem=bai` để xem từng bài.

Cả bốn dùng một khuôn (`apps/web/src/lib/courseMaterials.ts`):

- **Tổng phần trăm**, bốn phần: chữ và bài học 15, tranh 15, phim và video 50, sách và sản phẩm kèm 20.
- **Đã có trên web**: đếm thẳng từ database, không cần luồng nào gửi gì. Mỗi bài có hay chưa: bài đọc, từ/thành ngữ, tiếng đọc, bài tập, tranh, video. Bài chỉ có bài tập (bài kiểm tra) không bị tính là thiếu.
  - Book lấy theo: English/Vietnamese Idioms là chủ đề tên `Book N: …`; HSK là khoá `hsk-N-goc` (cấp đã tách quyển thì lấy `hsk-N-quyen-M`); English Global là khoá `tieng-anh-<lớp>-tap-<tập>`.
- **English Idioms** lấy số tổng từ `d/index.json` của trang «từng thành ngữ» (`xem/build_xem.py`), vì kịch bản, clip, thẻ… không nằm trong bài.
- **Máy chủ đang làm**: các bảng do luồng tự gửi (phần dưới của tài liệu này).

### Luồng muốn đưa thêm số liệu

Gửi `Project` JSON lên Redis như cũ (`ops:content-progress:<mã>`), thêm hai trường:

```json
{
  "id": "hsk-sach",
  "title": "HSK · sách lật",
  "updatedAt": "2026-12-11T16:00:00Z",
  "course": "hsk",
  "steps": [
    { "key": "kem-sach", "part": "kem", "label": "Sách lật", "done": 1, "total": 9, "unit": "Book" },
    { "key": "kem-baihat", "part": "kem", "label": "Bài hát", "done": 0, "total": 9, "unit": "bài" }
  ]
}
```

- `course`: một trong bốn mã ở trên.
- `part`: `chu`, `tranh`, `phim` hoặc `kem`.
- `key` trùng bước đang có thì số gửi lên **thay** số đếm; khoá mới thì thêm một dòng vào phần đó. Khoá đang có: `chu`, `tu`, `am`, `baitap`, `tranh`, `phim`, `kem-sach`.
- Chỉ gửi số đo được. Chưa đo thì `"done": null`.
- `groups`, `progress`, `workers` (bảng chi tiết, máy đang chạy) vẫn như cũ.

Gửi (chạy trên server 224):

```bash
docker exec -i feedbackme-redis-1 redis-cli -x SET ops:content-progress:hsk-sach < du-an.json
```

Địa chỉ: `/admin/tien-do-hoc-lieu` (chỉ Platform Admin; mục «Tiến độ học liệu» trong menu admin, nhóm Catalog).

Trang theo dõi việc **sinh học liệu cho nhiều môn/khoá**. Mỗi môn là một «dự án» tự đẩy bảng tiến độ của mình lên Redis; trang chỉ hiển thị, không biết gì riêng về môn nào.

## Mô hình dữ liệu

- Khoá Redis: `ops:content-progress:<mã dự án>`; giá trị là JSON kiểu `Project` (xem đầu `apps/web/src/app/admin/tien-do-hoc-lieu/page.tsx`): `id`, `title`, `subtitle`, `updatedAt`, `link`, `stats[]` (ô số liệu), `pipelines[]` (việc đang chạy), `forecast`, `groups[]` (bảng ma trận: cột = công đoạn, hàng = đối tượng như cấp/Chủ đề/bài; mỗi ô `done|partial|todo|na` + chi tiết), `notes[]`.
- Thêm môn mới: chỉ cần ghi một khoá `ops:content-progress:<mã mới>` đúng khuôn trên, không sửa trang.
- Luồng không có bảng từng ô thì đẩy `progress[]` (`{label, done, total, note}`, mỗi mục một công đoạn đếm số), ví dụ Vietnamese Idioms.

## Bảng «Worker đang chạy» (từ 10/12/2026)

Đầu trang hiện bảng cho mọi dự án có trường `workers[]` (`name`, `host`, `job`, `file`, `state` = `busy|idle|on|done|off`, `at`, `last`). English Idioms: 232 lấy 7 dịch vụ systemd (`film/workers232.py`, gửi kèm bảng tiến độ 10 phút một lần), 224 thêm 4 container (`video/tien_do_224.py`). `busy` = nhật ký vừa ghi trong 20 phút. Thêm worker mới thì thêm vào danh sách ở hai tệp đó.

## Xem theo Book (từ 07/12/2026)

Thầy muốn xem «mỗi sách đang có gì, thiếu gì», nên trang gom dự án thành **Book** ở phía trang (`apps/web/src/lib/contentProgress.ts`, có test), không bắt các luồng đổi script đẩy:

- **Bảng tổng quan** ở đầu: mỗi họ khoá một khối (English Idioms 33 Book, Vietnamese Idioms 12 Book, HSK 1–9), mỗi Book một hàng: % hoàn thành và số việc xong/tổng của từng phần Bài · Ảnh · Phim · Âm thanh · Sách lật · Lên web · Khác. Book chưa có dự án nào báo thì gộp một hàng «chưa bắt đầu». Ô «—» là luồng chưa theo dõi phần đó.
- Bấm tên Book (`?book=<họ>-<số>`, ví dụ `?book=hsk-4`) để xem chi tiết bên dưới: ô số liệu, việc đang chạy, bảng từng bài/Chủ đề của đúng Book đó.
- **Xếp vào Book:** HSK theo bảng `units-N` (hàng `HSK N` của bảng «Khung theo cấp» đi kèm); Idioms theo «Book N» ở đầu tên bảng, không có thì theo tên dự án. Hai dự án báo cùng một Book (HSK 1–3 từng đẩy cả `hsk-a-13` lẫn `hsk123`) thì lấy dự án cập nhật sau.
- **Xếp công đoạn vào phần** theo tên cột/mục (`partOf`): «Lời nhắc ảnh», «kịch bản» là Bài; «… ảnh», «khung hình» là Ảnh; «clip», «ráp», «phim» là Phim; «Lên Limio/web» là Lên web; bài hát, 3D, AR, bài nói là Khác.
- **% hoàn thành:** dự án có ô «… hoàn thành: N%» thì lấy đúng số đó (English Idioms Book 1); còn lại là trung bình các phần, mỗi phần nặng như nhau.
- Họ khoá và số Book dự kiến nằm ở `FAMILIES`; khoá mới không thuộc họ nào vẫn hiện ở dòng «Môn khác».
- Redis chỉ là chỗ chứa bản chụp: số liệu gốc nằm ở thư mục làm việc của từng dự án và script vận hành tính lại được. Mất Redis thì chạy lại script đẩy.

## Dự án HSK bản gốc

Script (ngoài repo): `~/Documents/Limio/hsk-progress/hsk_progress.py` (`--push prod` hoặc `--push local`), đọc thư mục `~/Documents/Limio/hsk*-goc/` và tệp `ops-state.json` (các việc ghi tay: Chủ đề đã nhập thử/có âm thanh/lên Limio, việc đang chạy, dự báo).

Đẩy lên production cần ssh tới server 224 (`ssh limio224`): script chạy `docker exec feedbackme-redis-1 redis-cli -x SET …`.

## Dự án English Idioms Book 1 (từ 07/12/2026)

Khoá Redis `ops:content-progress:english-idioms`. 232 và 224 không gọi nhau được nên đi qua hàng đợi Vidgen:

- **232:** dịch vụ người dùng `idiom-tien-do` chạy `english-idioms/film/tien_do.py --loop`. Cứ 10 phút tính lại bảng (5 bài × khung, clip, ráp phim; 30 phim × 8 ô), gửi việc `idiom-progress` khi bảng đổi hoặc đã 1 giờ chưa gửi. Khung, clip chỉ tính xong khi tệp hiện tại đã qua máy soát (đúng md5), không đếm theo nhật ký worker.
- **224:** cron 10 phút chạy `english-idioms/video/tien_do_224.py` (trong `/home/codelab/services/idiom-media/english-idioms/video`). Lấy bảng mới nhất, điền cột «Lên web» (theo `applied.json`) và «Sách lật» (theo `sach-applied.json`), thêm ô «Book 1 hoàn thành» rồi `docker exec feedbackme-redis-1 redis-cli -x SET`.
- Bảng 232 gửi đã quá 3 giờ thì trang ghi chú ở đầu (dịch vụ 232 có thể đang dừng), không đoán số.

## Dự án Vietnamese Idioms Book 1 (từ 07/12/2026)

Khoá Redis `ops:content-progress:vietnamese-idioms`. Luồng Vietnamese tự ghi `/home/codelab/services/vi-idioms/status.json` (`stages[{name, done, total, note}]`, `blockers`, `now`); cron 10 phút trên 224 chạy `vietnamese-idioms/tien_do_224.py` (bản chép ở cùng thư mục đó) đổi sang `progress[]` rồi ghi Redis. Mục «Cả khoá: …» thành ô số liệu, không tính vào Book 1. status.json quá 6 giờ chưa cập nhật thì trang ghi chú luồng có thể đang dừng. Phim Vietnamese là phim ghép ảnh (CPU) từ 4 ảnh cảnh, không có clip AI.

## Trạng thái trên trang quy trình

Trang quy trình (`/admin/thanh-phan-hoc-lieu`, kiểu xem «Quy trình làm khoá») ghi **Đang làm / Đang chờ / Không có máy chạy** trên từng bước. Trang tĩnh hỏi `GET /api/admin/content-progress?id=english-idioms` (chỉ quản trị) mỗi phút; API đọc đúng danh sách worker ở trên từ Redis. Cách suy ra trạng thái từng bước nằm ở hàm `stepNow` trong `apps/web/scripts/content/english-idioms/xem/xem.html`. Thợ ảnh gửi kèm `doing` (chân dung, ảnh cảnh hay clip) và số Book đang vẽ chân dung (`film/workers232.py`).

## Góp ý của người rà soát

Trang quy trình (`/read/english-idioms-xem`) có nút 💬 ở từng ảnh, clip, phim, chân dung, kịch bản. Góp ý lưu vào Postgres của limio.vn,
mỗi góp ý một dòng `SiteSetting` khoá `content-note:english-idioms:<uuid>` (API `/api/admin/content-notes`, chỉ quản trị). Không xoá; xử lý xong thì
bấm «Đánh dấu đã xử lý».

Người làm đọc các góp ý chưa xử lý trên server 224:

```bash
ssh 224 "docker exec feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At -c \"SELECT value FROM \\\"SiteSetting\\\" WHERE key LIKE 'content-note:english-idioms:%' AND value LIKE '%\\\"done\\\":false%'\""
```
