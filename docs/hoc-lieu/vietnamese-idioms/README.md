# Vietnamese Idioms (khoá thành ngữ Việt Nam) · Giai đoạn 1

Ngày 06/12/2026. Thầy Phạm Xuân Lâm giao: mở khoá thành ngữ Việt theo mô hình English Idioms (nhiều Book, mỗi Book 5 bài × 6 thành ngữ, gia đình nhân vật, phim, sách lật, AR, bài hát; học online miễn phí, chỉ sách giấy thu tiền), nhưng bối cảnh, nhân vật, văn hoá là Việt Nam.

**Trạng thái: giả định tạm, chờ thầy chốt.** Giai đoạn 1 là tài liệu. Từ 06/12/2026 phiên điều phối yêu cầu dùng đề xuất của em làm quyết định tạm cho 15 câu hỏi ([05](05-cau-hoi-mo-cho-thay.md)); **đối tượng người học tạm là phương án C** (lõi tiếng Việt, giải thích song ngữ Việt–Anh). Dữ liệu máy đọc của Book 1 ở `apps/web/scripts/content/vietnamese-idioms/`. Chưa sinh ảnh, phim, audio.

| Tài liệu | Nội dung |
|---|---|
| [01-series-bible.md](01-series-bible.md) | Giả định về người học (kèm khuyến nghị), nơi và thời, dàn 8 nhân vật, xung đột, mạch truyện Book 1 theo 5 bài |
| [02-ung-vien-30-thanh-ngu-book1.md](02-ung-vien-30-thanh-ngu-book1.md) | 30 ứng viên: nghĩa, cách dùng, nguồn gốc (chỉ khi xác minh), độ chắc, ý cảnh nghĩa đen |
| [03-chu-de-tranh-va-kiem-chung.md](03-chu-de-tranh-va-kiem-chung.md) | Chủ đề tránh, nguyên tắc kiểm duyệt, chi tiết cần kiểm chứng, vấn đề pháp lý cần hỏi |
| [04-ke-hoach-tai-dung-cong-cu.md](04-ke-hoach-tai-dung-cong-cu.md) | Tái dùng công cụ `english-idioms` theo tham số ngôn ngữ; các giai đoạn; quy tắc chạy máy |
| [05-cau-hoi-mo-cho-thay.md](05-cau-hoi-mo-cho-thay.md) | 15 câu hỏi, mỗi câu có đề xuất |
| [06-ho-so-nhan-vat.md](06-ho-so-nhan-vat.md) | Hồ sơ nhân vật đủ để làm thương hiệu |
| [nhan-vat.json](nhan-vat.json) | Bản máy đọc của hồ sơ nhân vật |

## Điều cần lưu ý

- **Mọi tên** (khoá, quán, ngõ, nhân vật) là tên làm việc, chưa tra nhãn hiệu.
- **«Độ chắc»** của thành ngữ là em tự chấm theo hiểu biết, **chưa đối chiếu từ điển in** và chưa có người bản ngữ soát. Chỗ nào nguồn gốc không rõ, em ghi «không rõ (dân gian)» hoặc «chưa xác minh».
- Các dẫn chiếu pháp luật (xuất bản, điện ảnh, mạng xã hội, nhãn AI) lấy từ kết quả tìm kiếm 06/12/2026, **chưa đọc văn bản gốc**; không phải ý kiến pháp lý.
- Khi thầy duyệt xong, giai đoạn 2 (Qwen, Vidgen) chỉ chạy trên server khi máy rảnh.

## Kiểm lại chỗ «chưa xác minh» (06/12/2026)

Rà lại 03 và 02: những chi tiết chưa chắc **không nằm trong nội dung dùng thật**; chúng chỉ nằm ở tài liệu kế hoạch với nhãn «chưa xác minh». Quy tắc cho nội dung dùng thật (sách, bài, phim): nguồn gốc thành ngữ chỉ lấy từ tệp đã xác minh (hiện **rỗng**); không viết tên chợ, tên địa điểm, số liệu thời tiết, nguồn gốc món phở, cách phân bố món Tết theo vùng; câu giải thích «mạch rừng» và «bóc ngắn» bỏ; truyện Lý Bạch và Trang Tử không dùng. Test `book1.test.ts` giữ các điều này.

## Giai đoạn 2 (từ 06/12/2026)

Thầy chốt «Làm cuốn tiếng Việt luôn», chạy riêng luồng English và Vietnamese. Mã và chữ của khoá ở `apps/web/scripts/content/vietnamese-idioms/`:

| Tệp | Việc |
|---|---|
| `build.py` | Sinh manifest cho `pnpm import:course` từ `book1.json`, `lessons/bai-NN.json`, `intro.md`; kiểm tự động (không lộ đáp án trong tình huống, không kể nguồn gốc, không từ cần tránh, 2–4 câu đúng/sai là SAI). `python3 build.py --check` chỉ kiểm |
| `lessons/bai-NN.json` | Phần soạn thêm của từng bài: truyện, ví dụ có bản tiếng Anh, mẹo, tình huống, câu đúng/sai, câu điền |
| `intro.md`, `config.json` | Bài mở đầu; cấu hình ngôn ngữ (đối tượng tạm: phương án C) |
| `test_build.py` | `python3 -m unittest test_build` trong thư mục đó |

Mốc 1 (Bài 1 và bài mở đầu về chữ) đã nhập lên limio.vn ở trạng thái **nháp** (khoá `vietnamese-idioms`, chưa công khai). Mọi lựa chọn dùng đề xuất của em ở [05](05-cau-hoi-mo-cho-thay.md) là **giả định tạm, chờ thầy chốt**; đáng chú ý nhất là đối tượng người học. Mã lỗi tư duy của quiz có tiền tố `vi-` để không đè khoá English.
