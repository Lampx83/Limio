# Vietnamese Idioms · Kế hoạch tái dùng công cụ `english-idioms` theo tham số ngôn ngữ

Bản nháp 06/12/2026. **Chưa sửa dòng mã nào.** Em đã quét các tệp bên dưới để biết chỗ nào đang gắn chữ «English» hay slug `english-idioms`; số đếm là kết quả `grep` ngày 06/12/2026 trên worktree này. Nguyên tắc: **không làm hỏng khoá English Idioms đang chạy**; mọi thay đổi có cờ ngôn ngữ, mặc định là `en`.

## 1. Nguyên tắc

1. **Một bộ công cụ, một tệp cấu hình ngôn ngữ.** Thêm thư mục `apps/web/scripts/content/idioms-lang/<mã>/` (mã `en`, `vi`): cấu hình khoá, bộ nhân vật, bộ giọng, gói «văn hoá» cho đề vẽ, gói prompt Qwen. Công cụ đọc biến `IDIOM_LANG` (mặc định `en`).
2. **Không đổi tên thư mục `english-idioms/` ở bước đầu** (nhiều đường dẫn, bộ nhớ, tài liệu trỏ tới). Việc đổi tên (nếu cần) là một PR riêng, sau cùng.
3. **Dữ liệu tiếng Việt nằm riêng**, ví dụ `apps/web/scripts/content/vietnamese-idioms/` (syllabus, dữ liệu bài, nguồn gốc đã xác minh), không trộn vào `data_ch*.py`.
4. **Việc nặng chạy trên server** (xem mục 6); trên Mac chỉ sửa mã và chạy kiểm tra nhẹ.

## 2. Bản đồ các thành phần và việc phải làm

| Thành phần | Hiện trạng (em đã đọc/đếm) | Việc cho Vietnamese Idioms | Cỡ việc |
|---|---|---|---|
| `lib.py` (khuôn `I`, `L`) | Trường `m` (nghĩa tiếng Anh), `v` (nghĩa tiếng Việt), `e` = ví dụ (en, vi), `c` tình huống tiếng Anh; gắn với khoá dạy tiếng Anh cho người Việt | Khoá mới cần khuôn **song ngữ đảo chiều**: thành ngữ, ví dụ bằng tiếng Việt; giải thích bằng tiếng Anh (và tiếng Việt nếu phương án B/C). Thêm `lib_vi.py` hoặc tham số `src`, `gloss` thay vì sửa `lib.py` | Trung bình |
| `qwen/` (`gen_idioms.py`, `gen_pool.py`, `gen_lessons.py`, `qwenlib.py`…) | Prompt viết cho «Vietnamese self-learners» học tiếng Anh; pool lấy từ Wiktionary và danh mục QQEnglish; luật kiểm (`k` sai/đúng, `g` điền từ) giả định tiếng Anh | Prompt mới cho tiếng Việt; **không** dùng Wiktionary làm pool tự động: pool Book 1 là danh sách đã duyệt ở [02](02-ung-vien-30-thanh-ngu-book1.md). Qwen chỉ viết: ví dụ, tình huống, câu hỏi; **cấm** viết nguồn gốc. Kiểm tự động thêm: thanh/dấu hợp lệ, độ dài, không từ trong bảng cấm ([03](03-chu-de-tranh-va-kiem-chung.md)) | Lớn |
| `build.py`, `build_part2.py`, `import:course` | Sinh manifest; slug, tên khoá viết cứng | Đọc cấu hình ngôn ngữ; `--into <courseId>`, `--replace` chỉ khi nháp và chưa học viên (đã có) | Nhỏ |
| `syllabus/` (`parts.py`: 5 bài một Book; `compose.py`; `labels.json`…) | Chia Book theo 5 bài; tên Book | Dùng nguyên `PART = 5`; tên Book từ cấu hình | Nhỏ |
| `film/series_cast.py`, `voices.py`, `book1.py`, `options.py` | Dàn 24 người Anh; giọng «British» viết cứng; phim bằng LTX 4 cảnh | Dàn mới từ [06](06-ho-so-nhan-vat.md): `idioms-lang/vi/cast.py` (đọc từ `nhan-vat.json`); `voices.py` thành bảng theo ngôn ngữ; **lời thoại tiếng Việt** | Lớn |
| `film/worker.py`, `chen.py`, `loi.py`, `assemble.py`, `soat.py` | `worker.py` có 4 chỗ chữ «English»; `chen.py` chèn thẻ chữ; `soat.py` đếm đầu người | Phông có đủ dấu tiếng Việt cho `chen.py`; soát thêm bảng từ khoá cấm; phụ đề `.srt` tiếng Việt (và Anh) | Trung bình |
| `book/` (`layout.ts` 7 chỗ «English», `book.css`, `typeset.ts`, `content.ts`) | Dàn trang sách lật, mỗi trang một hình, 3 ví dụ, trang QR 6 mã | Chuỗi tiêu đề theo cấu hình; **dàn chữ tiếng Việt** (dấu chồng, phông, cách ngắt dòng: phải thử, `typeset.test.ts` có thể cần ca thử tiếng Việt); luật sách giữ nguyên (xem `idiom-flipbook-rules`) | Trung bình |
| `ar/` (IdiomLens, `targets.ts/json`) | AR gắn theo `/ar/english-idioms/...` | Thư mục AR theo slug; ảnh nhận diện từ ảnh minh hoạ mới | Nhỏ |
| `apps/web/src/lib/books.ts`, `bookLinks.ts`, `upload-book.ts` | `BOOKS` chỉ có `"english-idioms"`; mã QR trong `bookLinks.ts` theo slug | Thêm `"vietnamese-idioms"`; `bookLinks` theo slug; mã QR đã in không đổi | Nhỏ |
| `IdiomsLanding.tsx`, `idiomsLanding.ts`, `app/english-idioms/page.tsx` | Hằng `IDIOMS_SLUG`, đường `/english-idioms`, chữ viết cứng trong `idiomsLanding.ts` (8 chỗ «English») | Trang `/vietnamese-idioms` dựa dữ liệu (chữ, màu bìa, ảnh) theo ngôn ngữ; nên tách dữ liệu trang khỏi mã để thêm ngôn ngữ thứ ba không phải sửa mã | Trung bình |
| `sync-idiom-meta.ts`, `attach-idiom-media.ts`, `center-idiom-audio.ts` | Slug viết cứng (2–3 chỗ mỗi tệp) | Nhận `--course <slug>` | Nhỏ |
| `media/vidgen.py`, `gen_media.py`, `gen_audio.py`, `gen_videos.py` | Ảnh, audio, video qua Vidgen | **Audio tiếng Việt:** cần xác minh Vidgen có giọng tiếng Việt đúng thanh điệu (câu hỏi 7) | Chưa biết |
| Kiểm tra (`*.test.ts`, `test_*.py`) | Nhiều bài kiểm có slug `english-idioms` | Giữ nguyên; thêm bài kiểm cho cấu hình ngôn ngữ và dữ liệu tiếng Việt (30 thành ngữ không trùng, mọi thành ngữ có nghĩa, không có nguồn gốc chưa xác minh) | Trung bình |

## 3. Cấu hình ngôn ngữ (đề xuất)

```jsonc
// apps/web/scripts/content/idioms-lang/vi/config.json (đề xuất, chưa tạo)
{
  "code": "vi",
  "courseSlug": "vietnamese-idioms",
  "courseTitle": "Vietnamese Idioms",
  "source": "vi",           // ngôn ngữ của thành ngữ và truyện
  "glossLangs": ["en"],      // lớp giải thích (thêm "vi" nếu phương án B/C)
  "country": "VN",
  "castFile": "../../vietnamese-idioms/nhan-vat.json",
  "voiceStyle": "vi-north-south",
  "imageCulture": "vi-hanoi-modern",   // gói mô tả bối cảnh cho đề vẽ
  "bookVolumeNames": ["..."]
}
```

Hai mã `en` (mặc định) và `vi` đều trỏ cùng khuôn bài (5 bài × 6 thành ngữ); chỉ khác cấu hình, bộ nhân vật, và bộ prompt.

## 4. Cách làm theo giai đoạn (mỗi giai đoạn một PR, thầy duyệt từng bước)

| Giai đoạn | Việc | Chạy ở đâu | Cần thầy duyệt gì trước |
|---|---|---|---|
| 1 (**đã làm trong PR này**) | Bible, danh sách 30, chủ đề tránh, kế hoạch, câu hỏi | Mac (chỉ viết tài liệu) | Không |
| 2a | Thầy trả lời câu hỏi; chốt bible, 30 thành ngữ | — | **Bible và danh sách 30** |
| 2b | Tách cấu hình ngôn ngữ (không đổi hành vi khoá English); thêm bài kiểm | Mac (sửa mã, test nhẹ) | Không |
| 2c | **Thử Qwen trên 30 thành ngữ, so với danh sách đã duyệt:** đo lỗi nghĩa, lỗi dạng chữ, ví dụ sai; rồi quyết tỉ lệ Qwen/người soát | Server 232 qua ssh (tải máy, hàng đợi kiểm trước) | Danh sách duyệt làm chuẩn |
| 2d | Qwen soạn 5 bài Book 1; người bản ngữ soát | Server | Người soát bản ngữ (câu hỏi 12) |
| 2e | Chân dung 8 nhân vật, khung phong cách (qua hàng đợi Vidgen); thầy duyệt khung | Server (Vidgen) | **Chân dung nhân vật** |
| 2f | Thử một thành ngữ làm phim đủ 4 cảnh (kiểm lời thoại tiếng Việt, phụ đề) | Server | Mẫu phim |
| 3 | Làm hết Book 1: bài học, audio, phim, sách lật, AR, trang giới thiệu `/vietnamese-idioms`, deploy | Server | Duyệt từng khâu |

## 5. Khuôn phim (giữ nguyên từ thầy chốt cho English Idioms)

- Mỗi thành ngữ: **4 cảnh**: 1 nghĩa đen · 2 **nói nghĩa bằng lời thường, không nhắc thành ngữ** · 3, 4 dùng thành ngữ. Giữa cảnh 1 và 2: thẻ **đếm ngược 3 giây** «Đoán nghĩa trước khi xem tiếp» (bản tiếng Việt của thẻ).
- Clip thoại **8 giây**: 2 giây đầu cho người xem hiểu bối cảnh, rồi lời, rồi thêm 1 giây. Phim không kết ngay sau câu cuối.
- Cảnh sinh bằng GPU phải **độc lập**; chữ giới thiệu chèn sau, **không dùng GPU** (`chen.py`).
- Phong cách: **phương án 21**; ảnh và cảnh **không có chữ**.

Phụ thuộc cần xác minh: **LTX có nói tiếng Việt đúng thanh điệu không?** Em **chưa biết** (không có kết quả thử). Nếu không thì phương án dự phòng: clip không thoại + lồng tiếng bằng giọng tiếng Việt riêng (cần công cụ TTS/giọng đạt chất lượng) hoặc phụ đề tiếng Việt thay thoại. Quyết định này đổi cả quy trình, nên là câu hỏi 7.

## 6. Quy tắc chạy máy (theo luật của thầy)

Việc nặng chạy trên server, **không chạy trên Mac**. Trước mỗi lần chạy giai đoạn 2c trở đi em sẽ:

1. `ssh` vào máy và đọc **tải** (`uptime`, `nvidia-smi` hoặc tương đương) và **hàng đợi** (Vidgen `/jobs`, `~/hl-queue`, `GPU.lock`); nếu máy đang bận việc người dùng hay slide bài giảng thì **để lại**, ghi vào ghi chú rồi chờ;
2. dùng đúng một worker cho một loại việc, không chạy song song với phim English Idioms đang xử lý (theo bộ nhớ: GPU 232 chia lượt);
3. media (ảnh, video, audio) đi qua hàng đợi Vidgen; khoá chống trùng có tiền tố phiên bản riêng (`vi1-…`) để không đụng việc cũ;
4. không dùng lệnh xoá trong lệnh chạy (dùng thư mục mới hoặc `mv`);
5. xong việc thì báo lại và tự dừng tiến trình nền của phiên mình.

Em **chưa chạy thử trên server trong giai đoạn này** (không có việc nặng nào ở giai đoạn 1).
