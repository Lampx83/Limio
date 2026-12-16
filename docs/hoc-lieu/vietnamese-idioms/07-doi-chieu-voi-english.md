# 07 · Đối chiếu với English Idioms: Vietnamese phải đủ như vậy

Thầy Lâm dặn 07/12/2026: English Idioms có gì thì Vietnamese cũng phải đủ. Ngày 11/12 thầy nhắc lại (phiên điều phối chuyển lại): «gom chung hết vào khoá ENglish Idioms có cái gì là các khoá khác cũng phải có».

Bảng dưới đối chiếu ngày **11/12/2026** từ mã trên `main` và dữ liệu Book 1 của hai khoá trên limio.vn.

**Trang mẫu một thành ngữ đủ bộ** (câu «Có công mài sắt, có ngày nên kim», chờ thầy duyệt trước khi làm cho cả 30): https://claude.ai/artifact/3p6aeAEPergxVbWByHZhpu

## Đã có

- 30 phim thành ngữ ở Book 1 (4 khung Full HD, dựng bằng CPU, thầy chốt không dùng LTX cho bản Việt).
- 7 bài học, 111 câu hỏi (chưa có người bản ngữ soát).
- Danh sách từ vựng ở 5 bài, nên ôn thẻ trên web chạy được (chưa có tiếng).
- Trang giới thiệu `/vietnamese-idioms` (đơn giản hơn bản English: chân dung đứng yên, chưa có nút đọc sách).

## Còn thiếu

### Đợt 1: sửa mã và viết chữ, không tốn GPU

| Phần | English | Vietnamese | Chỗ cần sửa |
|---|---|---|---|
| Sách lật đọc trên limio.vn, có PDF | Có | Bản nháp ngoài web, chưa có PDF | Thêm vào `BOOKS` ở `apps/web/src/lib/books.ts`, đăng bằng `scripts/upload-book.ts`; nút đọc ở trang giới thiệu |
| Đoán nghĩa dưới phim, nút nghe câu ví dụ | Có | Chưa | `LessonContent` chỉ bật khi khoá có ngôn ngữ `en`; `lib/idiomLively.ts` đọc giọng `en-US` và tìm mục «Examples»; `lib/idiomBranch.ts` cần tệp phụ đề, phim Việt chưa có |
| Ví dụ mỗi thành ngữ | 3 | 2 | `vietnamese-idioms/lessons/bai-0N.json` |
| Hình nhân vật ở bài mở đầu | Có | Chưa gắn | Đã có 8 chân dung |
| Thẻ giấy in kèm mã QR | Có | Chưa | `lib/idiomCards.ts` và `/cards/english-idioms` đang gắn cứng tiếng Anh |

### Đợt 2: tra nguồn, thu giọng, dựng bằng CPU

| Phần | English | Vietnamese | Chỗ cần sửa |
|---|---|---|---|
| Chuyện nguồn gốc có dẫn nguồn, liên kết đọc thêm | Có | 0/30 | Chỉ nguồn đã xác minh; thiếu nguồn thì ghi «chưa xác minh» |
| Tiếng đọc từng thành ngữ | Có | Chưa | Mục từ vựng thiếu `audioUrl` |
| Phòng nói với nhân vật | Nói với Rosie | Chưa (đề xuất: nói với Bống) | `lib/talkRooms.ts` |
| AR soi tranh sách | Có | Chưa, đã có 30 tranh | `lib/ar/targets.json`, `english-idioms/ar/` |
| Video dọc ở `/shorts` | Có kênh riêng | Chưa | `lib/shorts.ts` (tên kênh), `english-idioms/short/` |
| Lồng tiếng theo phim | 1 phim | Chưa | `lib/dubFilms.ts` |

### Đợt 3: cần GPU, xếp sau English Idioms

| Phần | English | Vietnamese |
|---|---|---|
| Bài hát | Book 1: bài từng Lesson và bài cả Book | Mới có lời mẫu trên trang mẫu |
| Video mở bài | Có | Chưa |
| Chân dung cử động | Có | Chưa |
| Mô hình xoay 3D | 2 mẫu (`lib/ar/models3d.json`) | Chưa |
| Số Book | 35 | 1 (kế hoạch 12, xem `10-lo-trinh-12-book.md`) |

Tiến độ ở trang quản trị: thầy đã yêu cầu một tab học liệu chung cho các khoá, một phiên khác đang làm. Không dựng trang riêng cho Vietnamese.

## Thứ tự làm

1. Thầy duyệt trang mẫu.
2. Đợt 1, rồi đợt 2.
3. Đợt 3 khi GPU rảnh khỏi English.

Việc nặng chạy trên server, không chạy trên Mac.

## Cách làm chung với English

- **Ghi công:** trang bản quyền của sách ghi «Tranh, phim và âm thanh làm với Vidgen, vidgen.vn», không dùng chữ AI (#275; đã có trong `book/vi-book.ts`).
- **Ảnh:** gửi Vidgen với quality `medium` (#249).
- **Quy định chung mọi khoá Idioms:** `docs/hoc-lieu/idioms-quy-dinh-chung.md`.
