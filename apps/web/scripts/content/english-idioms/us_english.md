# English Idioms đặt ở nước Mỹ — phần đã làm và phần chờ thầy quyết (06/12/2026)

Thầy chốt 06/12/2026: khoá English Idioms đặt ở Mỹ. Luồng này chỉ làm phần **dễ hoàn tác**: sửa chữ và mô tả trong nguồn
(git), không đụng ảnh, phim, sách đã dựng, không đẩy lên 232 hay prod.

## Đã làm (trong repo, `python3 us_english.py`, chạy lại an toàn)

| Tệp | Nội dung đổi |
|---|---|
| `film/series_cast.py`, `film/voices.py` | «British» → «American» (47 + 20 chỗ, gồm giọng LTX); jumper→sweater, trainers→sneakers, dungarees→overalls, wellington→rubber boots, fringe→bangs, braces→suspenders, waistcoat→vest, trouser suit→pantsuit, tracksuit→track jacket, đồng phục cảnh sát Anh → Mỹ, greengrocer→produce seller |
| `film/lessons.py`, `film/book1.py` | cùng bộ từ + English cottage→American farmhouse, taxi kiểu London→taxi vàng, xe buýt hai tầng→xe buýt thành phố, pavement→sidewalk, torch→flashlight, football→soccer, crisps→chips, biscuit (món ăn)→cookie, flat (căn hộ)→apartment, birthday tea→birthday party, chính tả Mỹ |
| `talk/talk.json` | neighbour→neighbor, football team→soccer team |
| `book/source/book1.json` | chỉ chính tả (neighbor, recognize, program, favorite, Rosie's mom, colorful…). Nhãn «British/American» của thành ngữ giữ nguyên |
| `syllabus/newtext_fixes.json` | neighbor |

Giữ nguyên: tên chó «Biscuit», khoá nhân vật `"biscuit"` trong `who`, thành ngữ «mum's the word», «spill the tea».
Bốn kịch bản thử `film/films.py`, `options.py`, `samples.py` và các tệp dữ liệu khoá cũ `data_ch*.py` (Bài 1–10 cũ, nay ẩn) không đổi.

## Chưa làm — cần thầy quyết (em chưa đụng)

1. **Giọng nói của phim.** 82 clip Book 1 đã sinh (trên 232) đọc bằng giọng mô tả «British». Giọng Mỹ chỉ có ở clip mới;
   để đồng nhất cả 30 phim phải sinh lại toàn bộ clip (120 clip ≈ 170 giây/clip trên GPU, chia với luồng Vietnamese).
   Bản chép `~/idiom-film/code` trên 232 **vẫn là bản cũ** nên worker không bị lẫn kiểu giữa chừng.
2. **Hình.** 59 cảnh Book 1 có mô tả hình đổi (danh sách: `us_english_canh_doi.txt`); đa số chỉ là chính tả/đồ vật tương đương
   (waistcoat→vest) nhưng bối cảnh «nhà tranh Anh» → «nhà gỗ Mỹ», taxi, xe buýt, đồng phục cảnh sát nhìn khác. Khung đã đạt (23/30 phim)
   chưa sinh lại.
3. **Sách lật Book 1 (đã đăng ở /read/english-idioms)** và **bài học đang ở prod**: chữ trong bài dựng từ `syllabus/*.json` →
   DB prod; em chỉ sửa nguồn, chưa chạy `apply-syllabus` lên prod.
4. **Chưa xác minh:** ảnh tĩnh trong sách có chi tiết kiểu Anh nào (bìa, bảng hiệu, đồ vật) — cần người xem; chữ nằm trong ảnh (nếu có)
   không rà được bằng mã.

Khi thầy đồng ý dựng lại: chép `film/*.py` mới lên 232, đặt `RETAKE` cho các khung/clip cần làm lại (xem `idiom-film-samples` trong memory),
dựng lại video và sách bằng quy trình `video/apply-video.ts`, `book/build-book.ts`.

## Xem mắt khung Book 1 (06/12/2026, 106 khung `bai601`–`bai604` đã ra, theo sheet 4 phim/trang)

Chưa thấy lỗi đạo cụ nặng (kiểu «gối thành thú bông»); số người đúng. Những khung **kiểu Anh** cần sinh lại nếu thầy chốt Mỹ:
- `bai601f-F`, `bai601f-T`: xe buýt hai tầng đỏ kiểu London (kịch bản đã đổi sang «city bus»).
- `bai602c-P`: nhà mái rạ + cảnh sát đội mũ kiểu bobby (kịch bản đã đổi sang đồng phục Mỹ).
- `bai603d-den`, `bai604d-den`, `bai604f-P`, `bai602d-den`, `bai602e-den`: nhà khung gỗ kiểu Tudor/cottage (kịch bản đã đổi «farmhouse»).
- `bai603f-P`: cảnh sát đội mũ có huy hiệu sao — có thể chấp nhận.
Cần xem lại kỹ: `bai602c-T` có một vật tối nhỏ lơ lửng gần vai thầy giáo (có thể lỗi vẽ). Khung sân bóng có cột gôn bóng bầu dục (hợp bối cảnh Mỹ).
Chưa xem: `bai605*` (chưa có khung) và mọi clip (clip chỉ soát bằng máy; chưa xác minh bằng mắt).
