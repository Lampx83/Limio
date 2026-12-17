# Trang «Tiến độ học liệu» (admin)

> Từ 17/12/2026 trang này là **một trang duy nhất** cho cách máy tạo sách làm việc: hai tab «Mỗi từ có gì» và «Mỗi bài có gì» đã gộp (mỗi bài trong cột chọn bài có chấm có/chưa có từng thứ), thêm mục «Sách được chia thế nào» (sổ cái đơn vị → Lesson → Book → Collection). Đường dẫn `?xem=` cũ và `/cay` vẫn mở được và chuyển về đây. Xem `docs/van-hanh/may-tao-sach.md`.

## Từ 11/12/2026: một trang «Học liệu» cho mọi giáo trình

Địa chỉ `/admin/tien-do-hoc-lieu` (trang `/admin/thanh-phan-hoc-lieu` cũ chuyển về đây). Chọn giáo trình bằng `?khoa=<mã>`, `&xem=bai` để xem từng bài.

Trang có (từ 12/12/2026 gom vào một tab «Mỗi mục có gì», giáo trình có trang riêng cho từng mục như English Idioms chỉ còn tab này; giáo trình khác còn thêm tab «Mỗi bài có gì»; đường dẫn cũ xem=tong/muc/bai vẫn mở được): tổng phần trăm (chữ và bài học 15, tranh 15, phim và video 50, sách và sản phẩm kèm 20), **sơ đồ quy trình sinh học liệu** (bước nào cần bước nào, đã xong / đang làm / đang chờ / lỗi / chưa có, đang làm đúng món nào), bảng từng Book đã có gì trên web, và từng bài.

### Giáo trình khai bằng dữ liệu

Khuôn chung các bước (`STANDARD_STEPS`) và bốn giáo trình có sẵn ở `apps/web/src/lib/courseProfiles.ts`. Khoá các bước: `idioms` (danh sách mục học), `script`, `web`, `audio`, `ipa`, `exercises`, `pictures`, `portraits`, `live`, `frames`, `clips`, `assemble`, `publish`, `song`, `shorts`, `cards`, `ar`, `models3d`, `flipbook`, `landing`.

**Thêm giáo trình mới không cần sửa mã:** thêm một dòng bảng `SiteSetting`, khoá `course-materials:<mã>`, giá trị JSON:

```json
{
  "title": "Toán 6",
  "courses": "^toan-6-tap-[0-9]+$",
  "book": { "in": "slug", "match": "^toan-6-tap-([0-9]+)$", "number": "$1", "label": "Tập $1" },
  "plannedBooks": 2,
  "unit": "mục",
  "landing": "/toan-6",
  "steps": { "ar": { "skip": true }, "script": { "label": "Kịch bản video" } }
}
```

Chỉ `title` và `courses` là bắt buộc. Không khai `book` thì mỗi khoá là một Book. `steps` để đổi tên, đổi phụ thuộc (`needs`) hoặc bỏ (`skip`) một bước. Dòng trùng mã giáo trình có sẵn thì ghi đè từng trường.

### Số liệu lấy ở đâu

- Đếm thẳng từ database, không cần luồng nào gửi: danh sách mục học, bài trên web, tiếng đọc, bài tập, tranh, phim/video trên bài, sách lật.
- English Idioms lấy số chi tiết từ `d/index.json` của trang «từng thành ngữ» (`xem/build_xem.py`).
  Bản đó dựng từ bản xuất database do người chạy tay (`xem-lessons.json`), nên có thể cũ nhiều ngày. Vì vậy tranh mực, tiếng đọc, IPA và số
  bài trên web được đếm lại thẳng trong database lúc mở trang (`loadIdiomPartCounts`, hồ sơ có `liveParts`), chỉ Book 1–35.
- Bước đã đủ số mà máy vẫn báo «đang làm»: không nêu món cụ thể thì ghi «Đã xong» (máy đang làm việc khác); nêu món cụ thể thì ghi
  «Đủ số, đang làm lại N mục». Thợ báo `doing` (portraits/frames/clips) thì chỉ bước đó là «Đang làm».
- Ba trạng thái tách bạch cho mọi bước tự chạy: **đang làm** (tên món, Book/Lesson, giờ bắt đầu), **đang rảnh** (lý do rảnh, lần cuối máy báo, lượt kế),
  **không thấy máy báo** (từ giờ nào). Tranh mực chạy bằng cron 224: `auto/tranh-tu-dong.sh` ghi nhịp vào `media/tranh-tu-dong/nhip` mỗi lượt kể cả lượt nghỉ;
  nhịp im quá 45 phút thì báo mất tín hiệu. Chưa có tệp nhịp (script chưa chép lên 224) thì dùng lần ghi cuối của nhật ký và chờ 2 giờ, vì cron có lúc bỏ lượt
  không ghi gì. Máy chạy liên tục trên 232 ghi «dịch vụ đang bật từ…», «xét lại mỗi N phút», «nhật ký ghi lần cuối…» (nhật ký chỉ ghi khi có việc nên lâu không ghi chưa phải chết).
- Ô máy ở trạng thái tự chạy (bài hát, flashcard, video dọc, ráp phim, sách lật) luôn có ghi chú vì sao không dựng gì (`film/mon_dang_lam.py`).
- Còn lại do máy làm học liệu báo.

### Máy làm các giáo trình đang chạy (nhiều giáo trình cùng lúc), và chỉ làm món được tích

- Mỗi thẻ giáo trình (trang Học liệu, tab Khoá học, bảng chọn việc) có nút **Chạy** / **Tạm nghỉ** riêng, độc lập với các giáo trình khác (thầy Lâm 12/12/2026: «Cho phép làm song song nhiều courses»; trước đó 11/12 là mỗi lúc một giáo trình). Tạm nghỉ thì việc đang dở được làm nốt, không nhận việc mới, dữ liệu và ô tích giữ nguyên. Mỗi lần bấm ghi `AuditLog` `course.machines.started` / `course.machines.stopped` (ai, khoá nào, danh sách trước và sau).
- Danh sách đang chạy nằm ở `SiteSetting` `content-workers:active-courses` (JSON, thứ tự bấm Chạy; chưa chọn lần nào thì là `["english-idioms"]`). `content-workers:active-course` (một mã) luôn bằng khoá đầu danh sách, cho máy chưa cập nhật `toi_luot.py`: máy đó chỉ làm khi khoá của nó đứng đầu.
- Nhiều khoá cùng chạy dùng chung hàng đợi Vidgen và GPU 232. Vidgen xếp việc theo `rank` (nối cuối, admin kéo tay lên đầu/xuống cuối hoặc theo nhóm), chưa có ưu tiên theo giáo trình, nên mặc định các khoá xen kẽ theo thứ tự gửi. Nhường GPU bằng cách đặt việc gấp lên đầu hàng đợi, không bằng tệp giữ/dừng.
- Phần «Biên soạn» trong trang chi tiết khoá (`/admin/courses/<id>`): mỗi dòng là một món (`apps/web/src/lib/courseItems.ts`), cấu hình đi theo giáo trình nên các khoá cùng giáo trình dùng chung. Mỗi ô ghi có / một phần / chưa / không áp dụng, kèm ô tích «Làm». Mỗi ô đã bấm là một dòng `content-workers:tick:<giáo trình>:<món>`. Chưa bấm gì thì chỉ English Idioms có các món đang chạy sẵn được tích (`plan` trong `courseProfiles.ts`).
- Giáo trình mới khai bằng `SiteSetting` cũng tự có cột. Ô không đo được thì khai trong `items`, món đã có máy thì khai trong `auto`.

**Máy nào sinh học liệu cũng phải hỏi trước khi nhận việc mới:** `GET /api/ops/dang-lam` trả `{"courses": ["english-idioms", "hsk"], "itemsByCourse": {"english-idioms": ["pictures", "film"], "hsk": []}, "course": "english-idioms", "items": ["pictures", "film"]}` (`course`/`items` là khoá đầu, giữ cho máy cũ). Dùng sẵn `apps/web/scripts/content/english-idioms/toi_luot.py` (chép cạnh mã của máy):

```python
from toi_luot import toi_luot
if toi_luot("hsk", "pictures"):
    ve_tranh_ke_tiep()
```

```bash
python3 toi_luot.py hsk pictures || exit 0
```

Đổi lựa chọn là có hiệu lực, không cần deploy. Việc đang dở thì làm nốt, không huỷ. Không hỏi được web thì theo lần hỏi được gần nhất. Máy chỉ đăng hay gắn thứ đã làm xong, và máy báo tiến độ, không cần hỏi.

Máy English Idioms đã hỏi: trên 232 `idiom-film` và `idiom-books-film` (chân dung, chân dung cử động, phim), `idiom-build` (phim), `idiom-shorts`, `idiom-song`, `idiom-the` (thẻ giấy), `idiom-book` (sách lật); trên 224 cron `tranh-tu-dong.sh` (tranh, tiếng đọc), `ve-lai.sh` (tranh).

### Máy báo đang làm gì

Gửi `Project` JSON lên Redis (`ops:content-progress:<mã dự án>`), `course` là mã giáo trình:

```json
{
  "id": "hsk-may",
  "title": "HSK · máy làm học liệu",
  "updatedAt": "2026-12-11T16:00:00Z",
  "course": "hsk",
  "steps": [{ "key": "song", "done": 0, "total": 9, "unit": "bài" }],
  "workers": [
    {
      "name": "hsk-film", "host": "232", "job": "Quay phim bài khoá", "file": "worker.py", "state": "busy",
      "steps": { "clips": { "state": "run", "label": "Đang quay", "items": ["clip cảnh 1 · HSK 1 · Chủ đề 3"], "note": "" } }
    }
  ]
}
```

- `workers[].steps.<bước>.state`: `run` đang làm, `wait` đang chờ, `error` lỗi, `paused` tạm dừng, `auto` máy bật chờ việc. `items` ghi rõ món: khoá, Book, bài. Lỗi hay dừng thì `note` ghi lý do.
- `steps[]`: số đo của một bước (thay số đếm từ database). Chỉ gửi số đo được.
- Gửi lại ít nhất 30 phút một lần: quá 90 phút im thì trang không nói máy đang làm gì nữa.

Gửi (chạy trên server 224):

```bash
docker exec -i feedbackme-redis-1 redis-cli -x SET ops:content-progress:hsk-may < du-an.json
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

Trang quy trình (`/read/english-idioms-xem/index.html`, từ 13/12/2026 không còn nhúng trong trang quản trị) có nút 💬 ở từng ảnh, clip, phim, chân dung, kịch bản. Góp ý lưu vào Postgres của limio.vn,
mỗi góp ý một dòng `SiteSetting` khoá `content-note:english-idioms:<uuid>` (API `/api/admin/content-notes`, chỉ quản trị). Không xoá; xử lý xong thì
bấm «Đánh dấu đã xử lý».

Người làm đọc các góp ý chưa xử lý trên server 224:

```bash
ssh 224 "docker exec feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At -c \"SELECT value FROM \\\"SiteSetting\\\" WHERE key LIKE 'content-note:english-idioms:%' AND value LIKE '%\\\"done\\\":false%'\""
```

### Giới hạn việc nặng CPU khi nhiều giáo trình chạy song song (thầy Lâm duyệt 12/12/2026)

- Việc GPU (tranh, ảnh cảnh, clip LTX, chân dung cử động) đi qua hàng đợi Vidgen. Việc CPU (ffmpeg, Whisper, dựng sách lật/PDF, thẻ giấy) chạy ngay khi giáo trình của nó đang chạy, không nhường GPU, nhưng phải giữ một trong **4 ngăn** dùng chung trên 232, mỗi tiến trình tối đa **8 luồng**.
- Ngăn là tệp khoá `flock` ở `~/.cache/limio-cpu/ngan0..3.lock` (`apps/web/scripts/content/english-idioms/cpu_slot.py`, chép cạnh mã từng dịch vụ như `toi_luot.py`). Tiến trình chết thì ngăn tự nhả. Đổi số ngăn/luồng bằng `LIMIO_CPU_SLOTS`, `LIMIO_CPU_THREADS`. Không có `cpu_slot.py` cạnh mã thì dịch vụ vẫn chạy như cũ và in cảnh báo.
- Đã gắn ở: ghép phim (`film/assemble.py`, `film/chen.py`, `-threads 8`), bài hát (`song/auto_song.py`), video dọc (`short/auto_shorts.py`), sách lật (`book/auto_book.py`), dựng video bài (`video/build.py`), thẻ giấy (`the/auto_cards.py`). Whisper `cpu_threads` đưa về 8.
- 224 (8 lõi, chạy web production và DB) chỉ nhập bài lên web và cron; việc nhập từ các cron chạy lần lượt, mỗi lần một việc, qua khoá `flock -w` chung `/tmp/limio-nhap-224.lock`.

## Trang «Duyệt nhanh» ảnh, phim English Idioms (13/12/2026)

`https://limio.vn/read/english-idioms-xem/duyet.html` — người dạy khoá mở được; chấm cần tài khoản quản trị.
Mỗi lần một cảnh: ảnh, phim (nếu đã quay), mô tả tiếng Anh và tiếng Việt, nút chọn lỗi. Mã ở `apps/web/scripts/content/english-idioms/xem/`
(`duyet.html`, `duyet_build.py`, `duyet-publish.sh`); quy tắc chấm kiểm bằng `node --test duyet.test.mjs`.
Làm mới dữ liệu (chưa tự động): `bash duyet-publish.sh`.

Kết quả chấm lưu qua `/api/admin/content-notes` (`SiteSetting` khoá `content-note:english-idioms:<uuid>`):

| Trường | Giá trị |
|---|---|
| `item` | `<mã phim>:frame-<den/F/T/P>` hoặc `<mã phim>:clip-<1..4>` |
| `src` | tên tệp đã chấm, mang mã băm 10 ký tự đầu SHA-1 của tệp gốc trên 232: `duyetm/f-bai606a-F-<mã>.jpg` |
| `text` | `[Đạt] …` hoặc `[Không đạt] Lỗi ảnh: …; …. <ghi chú>` |
| `done` | `[Đạt]` lưu sẵn là đã xử lý; `[Không đạt]` để mở cho tới khi vẽ lại |

Chương trình phim tự đọc kết quả này (13/12/2026), đi qua hàng đợi Vidgen vì 224 và 232 không gọi được nhau:

1. Cron `idiom-gop-y` trên 224 (10 phút, `film/gop_y_224.py`) gửi mỗi góp ý một việc `idiom-review`.
2. Worker Book 2–35 trên 232 (`film/gop_y.py`) đọc việc đang chờ rồi huỷ. `[Đạt]` đúng bản đang có: coi là đạt, không vẽ đè. `[Không đạt]`:
   vẽ lại với hạt giống mới, chêm lời chê vào lời tả; «Không hợp trẻ em», hoặc chê đến bản thứ hai, thì đổi cả đề (chỉ ảnh).
3. Bản mới về (hoặc bản bị chê không còn) thì 232 gửi `idiom-review-done`; 224 đặt `done=true` cho góp ý đó.

Trang duyệt chỉ thấy bản mới sau khi chạy lại `duyet-publish.sh`; trước đó cảnh đã đóng góp ý vẫn hiện ảnh cũ ở trạng thái «chờ duyệt».
Phim Book 1 do thợ khác giữ, không nhận góp ý theo đường này.
