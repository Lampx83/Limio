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

## Ý chính phải nhìn thấy được (13/12/2026, từ đợt người chê)

- `book_gen.PICTURE_RULE` và `CLIP_RULE` đi vào mọi đề mới và đề viết lại: ý chính là tư thế to, không dựa vào vật nhỏ cầm tay, rót nước, khẩu hình, đuổi bắt, dây quấn; clip chỉ một cử động nhỏ tại chỗ.
- Cảnh đã viết sẵn mà chưa vẽ: `python3 loc_canh.py liet-ke 200` để Qwen chỉ ra cảnh nghi vấn, người viết đề mới, rồi `python3 loc_canh.py ap de.json`. Đừng để Qwen tự viết lại, và đừng chặn bằng từ khoá.

## Clip phim sách (13/12/2026)

Clip đứng cuối danh sách của `book_keys.py`; từ tối 13/12/2026 (thầy) `worker.admit` chỉ cho quay clip của cảnh mà ảnh đã được người duyệt bấm [Đạt] đúng bản đang có (máy chấm đạt chưa tính), mỗi lúc `CLIP_AHEAD` = 8 đoạn; cảnh chưa duyệt thì việc quay đang xếp hàng bị huỷ, clip đã làm giữ nguyên. Clip dựng xong được soát khi dồn đủ `CLIP_BACKLOG` = 4 đoạn (hoặc lúc máy rảnh).

Video dọc (`../short`): thành ngữ Book 2 trở đi đủ 4 ảnh được duyệt thì `anh.py` dựng short loại ảnh (giọng Vidgen theo nhân vật, mỗi thành ngữ một kiểu `auto_shorts.style_of`). Đến khi có tệp `~/idiom-shorts/dang-anh` trên 232 thì chỉ dựng MỘT bản mẫu, không đăng /shorts: xem ở `/read/english-idioms-xem/duyet/short-mau.html`. Video dọc loại phim cũng chỉ dựng từ ảnh đã duyệt.
Muốn tạm không quay: đặt tệp `~/idiom-film/giu-clip-chan-dung` rồi khởi động lại dịch vụ (giữ cả clip chân dung lẫn clip phim).
Một đoạn 10 giây Full HD mất khoảng 7 phút trên 232 (đo Book 1), và trong lúc quay 232 không vẽ ảnh.

## Kịch bản trên 232 là bản đang chạy

`books/bNN.json` trong git chỉ là bản chụp: máy phim tự đổi đề khung trượt nhiều lần và ghi thẳng vào tệp trên 232.
Sửa kịch bản thì kéo bản trên 232 về trước, đừng chép đè từ git lên.

## Trẻ em và cảnh nguy hiểm (13/12/2026)

Thầy: không vẽ trẻ em trong cảnh nguy hiểm. Sáng 13/12 có 4 ảnh được máy soát cho đạt mà trẻ đứng cạnh bếp, lò hay dưới tấm ván. Ba lớp chặn:

1. `kiem_de.hazard` xét đề ảnh và lời tả clip (before, after). Cảnh dính bếp, lò, nến, thang, ghế đẩu, kệ cao, mái nhà, ván, vật trên đầu trẻ
   thì máy phim giữ lại: không vẽ, không dựng clip, đến khi viết lại. Test `test_chu_tran` không cho kịch bản như vậy vào git.
2. `doi_canh` không nhận cảnh viết lại còn dính; viết lại lần hai dùng `anew=True` để Qwen không nhìn hình cũ.
3. `soat.ASK` hỏi thêm: trẻ đứng cạnh lò mở, bếp đang đun, ghế cao, vật dài nặng trên đầu.

4. Cảnh có trẻ được hỏi riêng về lửa (`soat.ASK_FIRE`): câu hỏi chung bỏ sót trẻ ngồi sát lò sưởi. Đừng đặt cảnh có trẻ ở
   «farmhouse kitchen»: máy vẽ hay tự thêm lò sưởi đang cháy.

Thêm hay sửa kịch bản thì chạy test. Ảnh đã đạt vẫn nên xem bằng mắt: máy soát có thể sót.
