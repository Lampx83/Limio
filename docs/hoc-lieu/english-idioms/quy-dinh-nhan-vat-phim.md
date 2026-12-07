# Quy định nhân vật và hình ảnh phim English Idioms

> **Quy định chung cho mọi ngôn ngữ nằm ở [`../idioms-quy-dinh-chung.md`](../idioms-quy-dinh-chung.md)** (nhân vật, trang phục, độ phân giải, tranh sách, bố cục web). Tệp này giữ phần riêng của English Idioms (mã, công cụ, dàn nhân vật Book 1); có luật mới thì sửa tệp chung.

Thầy Phạm Xuân Lâm chốt ngày 07/12/2026. Áp dụng cho mọi Book (sách lật, phim, ảnh, bài web). Khi làm Book mới hay sinh lại phim, đọc tệp này trước.

## 1. Nhân vật trong một phim (4 cảnh)
- Cảnh 1 (thành ngữ để đoán) và cảnh 2 (giải thích nghĩa) dùng **cùng một cặp nhân vật**.
- Cảnh 3 và 4 (ví dụ) được **thêm** nhân vật thứ 3, thứ 4 nếu cần; không bắt buộc.
- Một câu thoại tối đa 8 từ vì clip 8 giây chỉ chứa khoảng 2–3 giây lời.
- Cài đặt trong mã: `apps/web/scripts/content/english-idioms/film/onecast.py` (bộ kiểm thử `test_book1.py`).

## 2. Trang phục và phụ kiện
- **Mỗi Book, nhân vật có trang phục riêng** (Book sau khác Book trước).
- **Trong một Book không được đổi trang phục, kể cả phụ kiện** (mũ, kính, khăn, vòng cổ…). Ví dụ Book 1: ông Arthur luôn đội mũ lưỡi trai nâu (flat tweed cap) và mặc áo len xanh lá; không bao giờ đầu trần, không tóc xù.
- Cách bảo đảm: dùng chân dung nhân vật làm ảnh tham chiếu (`nv_<id>`), câu dặn trong lời nhắc sinh khung (`worker.lesson_body`), và bộ soát khung hỏi máy xem ảnh (`soat.arthur_capless`). Nhân vật khác chưa có kiểm tra riêng: nhìn bảng khung trước khi duyệt.
- Cảnh cố ý bỏ mũ (ví dụ mũ bay khỏi đầu) phải ghi chữ «cap» trong mô tả khung để bộ soát bỏ qua.

## 3. Dàn nhân vật
- Dàn cố định ở `film/series_cast.py` (24 người, 4 con vật). Thầy yêu cầu 03/12: nhiều người lớn quá, thêm 2 trẻ em (Oscar, Ivy) và 1 con vật (mèo Marmalade).
- Trang giới thiệu «Start here» của khoá phải liệt kê đủ nhân vật hay gặp trong phim (không chỉ 8 người đầu).

## 4. Hình ảnh
- Clip sinh ở **Full HD** (khổ `hd` 1920×1080 của vidgen-genai); 2K và 4K hết VRAM trên máy 232. Tranh cũng phải Full HD, tranh mẫu ≥1024 ngang, chân dung cao hơn mức cũ (xem tệp chung, mục A3).
- Ảnh trang sách khi chưa có phim = khung cảnh 1 của đúng phim đó (khớp clip); tranh mực cũ giữ lại nhỏ ở trang chữ hoặc trang sau, và khi có video thì đưa vào hộp «How to remember».
- Không dùng chữ «AI» trong sách; hình không nhoè, không vẻ số hoá.
