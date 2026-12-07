# 12 · Quy định chung của thầy Lâm cho mọi Book idioms (07/12/2026) và mức khớp của bản Việt

Nguồn: [`english-idioms/quy-dinh-nhan-vat-phim.md`](../english-idioms/quy-dinh-nhan-vat-phim.md) và lời thầy chuyển qua luồng điều phối. Luồng English sẽ gom thành `docs/hoc-lieu/idioms-quy-dinh-chung.md`; có tệp đó thì theo tệp đó và sửa tệp này cho khớp. Áp dụng cho **mọi Book của Vietnamese Idioms**.

| # | Quy định | Bản Việt | Ghi chú |
|---|---|---|---|
| 1 | Cảnh 1 và 2 của phim **cùng một cặp nhân vật**; cảnh 3, 4 được thêm người | **Khớp** (sửa 07/12: 28/30 phim trước đó cảnh 2 thêm người; nay cảnh 1 nhận người của cảnh 2, `phim_book1.py` kiểm bằng nhau) | Mô tả hình cảnh 1 thêm câu «… stands close by, watching» để thêm người, cần soát khi dựng khung |
| 2 | Câu thoại ngắn (English: tối đa 8 từ, clip 8 giây chỉ chứa 2–3 giây lời) | **Khớp theo cách riêng**: tối đa 12 âm tiết (tiếng Việt mỗi từ một âm tiết) | Đã rút 42 câu (PR 269) |
| 3 | Trang phục **mỗi Book một bộ, không đổi trong Book kể cả phụ kiện** | **Chưa khớp, cần thầy quyết** | Em đã làm Bống áo len mỏng ở nhà (một bộ), nhưng kiểu tóc đổi theo phim (`toc.json`, theo lời thầy «tóc vài kiểu, một phim một kiểu»), Bà Tư có hai bộ (áo mỏng, áo khoác dày cảnh 25, 27, 28), và `wardrobe.json` còn bộ riêng cho quán phở, mưa phùn, Tết. Giữa Book thì đổi bộ, đúng luật |
| 4 | Clip **Full HD 1920×1080** (khổ `hd`) | **Sẽ khớp**: chưa có clip nào; `vi_film.py` dùng `CLIP_SIZE=hd` | Mất khoảng 323 giây mỗi clip 8 giây, 120 clip ≈ 11 giờ máy |
| 5 | **Tranh cũng phải Full HD**, tranh mẫu ≥ 1024 ngang, **chân dung phân giải cao hơn** | **Chưa khớp** | API ảnh Vidgen chỉ nhận 5 tỉ lệ: 16:9 ra **1664×928**, 3:4 ra **1104×1472**; khổ Full HD cho ảnh (`hd` 1920×1088, `hd-dọc` 1088×1920) chỉ có ở dịch vụ genai trên 232, không qua API. Chân dung 4/8 đã ra 1104×1472 (≥ 1024 ngang nhưng không cao hơn khổ hiện tại). Đã tạm hạ ưu tiên 31 ảnh còn chờ |
| 6 | Ảnh trang sách khi chưa có phim = **khung cảnh 1 của đúng phim đó**; tranh cũ giữ nhỏ | **Chưa khớp** | 28/30 ảnh cảnh đang chờ khác nhân vật với cảnh 1 của phim (ảnh là cảnh nghĩa đen ít người). Hướng đúng: bỏ 30 ảnh cảnh này, dùng khung đầu cảnh 1 Full HD khi dựng phim |
| 7 | Sách lật: 5 bài một Book, ảnh mỗi trang, 3 ví dụ, trang nguồn 6 QR, không nói AI | Một phần | Bản nháp 60 trang chưa tranh; chưa có trang nguồn gốc, QR; đã bỏ chữ AI và ghi công Vidgen (#276) |
| 8 | Thẻ từ vựng chỉ dạng thẻ lật; mỗi Book có bài «Start here» chỉ giới thiệu nhân vật của Book đó; trang giới thiệu khoá chỉ hiện 5 Book và nút «More» | **Chưa xác minh** | Khoá Việt chưa có thẻ từ vựng; bài mở đầu có giới thiệu đủ 8 nhân vật chưa soát; trang khoá chỉ có 1 Book nên chưa cần «More» |
| 9 | Ảnh không nhoè, không vẻ số hoá; ảnh mới thử rồi thầy duyệt | Khớp từng phần | Ảnh Bống mới thầy đã duyệt «ok»; còn lại chưa |
| 10 | Mỗi khoá mang văn hoá nước dùng ngôn ngữ đó; học online miễn phí, chỉ sách giấy thu tiền | Khớp | |
