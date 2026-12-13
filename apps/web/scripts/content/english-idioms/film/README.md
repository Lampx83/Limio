# Phim English Idioms

## Chỉ một cách làm (13/12/2026)

Lời thầy nhắn phiên Vidgen, chuyển qua phiên điều phối: «1 đến 5 nếu làm lại thì cũng dùng cách mới thống nhất 1 cách làm thôi để cải thiện cho dễ».

- Khi làm lại phim Lesson 1–5 thì dùng chương trình đang làm Lesson 6 trở đi: bản chạy `~/idiom-film/code-b/film` trên 232
  (dịch vụ `idiom-books-film`, kịch bản `books/bNN.json`).
- Không sửa hay chạy tiếp đường cũ (`~/idiom-film/code/film`, kịch bản viết tay trong `lessons.py`) cho việc đó.
- Đây là quy tắc cho lần làm lại, không phải yêu cầu làm lại ngay.
- Lưu ý khi đến lúc làm: kịch bản Book 1 chưa có ở dạng `books/b01.json`, và đưa Book 1 vào chương trình mới thì chưa thử.

## Đề khó vẽ (13/12/2026)

- `kiem_de.py` kiểm đề một khung; `doi_canh.py` cho Qwen viết lại cảnh, giữ lời thoại và ý thành ngữ, cảnh cũ lưu ở `old_shots`.
- Máy phim tự đổi đề khi một khung trượt từ 3 lần; trượt liền 5 lần thì nghỉ 6 giờ.
- Đổi kịch bản hay câu lệnh: thử trên vài khung trước, giữ khung đã soát đạt.
- Đo trước và sau: `python3 do_anh.py ~/idiom-film/books-film.log [từ-dòng]`.
