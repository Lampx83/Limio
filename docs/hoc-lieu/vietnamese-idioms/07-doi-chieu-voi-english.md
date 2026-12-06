# 07 · Đối chiếu với English Idioms: Vietnamese phải đủ như vậy

Thầy Lâm dặn 07/12/2026: English Idioms có bài hát, mô hình 3D và nhiều thứ khác khá đầy đủ, Vietnamese cũng phải đủ. Bảng dưới là danh sách những thứ English có (đã đối chiếu thư mục `english-idioms/`) và hiện trạng bên Vietnamese. Số "xong" lấy từ `status.json` trên 224, không phải ước lượng.

| # | Hạng mục | English có | Vietnamese hiện nay | Việc cần làm |
|---|---|---|---|---|
| 1 | Nội dung bài, câu hỏi | 6 thành ngữ/bài, quiz | Xong (7 bài, 111 câu); chưa có người bản ngữ soát | Nhờ người bản ngữ soát |
| 2 | Nguồn gốc thành ngữ (`nguon-goc*.json`, mã QR nguồn trong sách) | Có, chỉ nguồn đã xác minh | Chưa có; luật cứng: chỉ nguồn đã xác minh, ghi "chưa xác minh" nếu thiếu | Soạn nguồn gốc 30 thành ngữ, tra từ sách tham khảo |
| 3 | Ảnh minh hoạ | Ảnh cảnh mỗi thành ngữ | 2/38 xong (Bống C, Chú Út H); còn lại xếp hàng Vidgen | Chờ, soát, gắn vào bài (vi-attach) |
| 4 | Sách lật (5 bài/cuốn, hình mỗi trang, 3 ví dụ, nguồn QR, dấu AR) | Có | Bản nháp 60 trang chưa có tranh | Dựng lại khi đủ ảnh; thêm trang nguồn gốc và dấu AR |
| 5 | AR (`ar/`: ảnh nhận diện, sổ tranh) | Có | Chưa | Làm sau sách |
| 6 | Phim 30 × 4 cảnh (khung hình + clip LTX có thoại) | Đang chạy trên 232 | Kịch bản 30/30 xong; khung và clip 0 | Viết bộ dựng phim Việt, thử một thành ngữ rồi chạy cả 30 (sau khi hàng English trống) |
| 7 | Phim ráp, video đoán nghĩa, khuôn video (`templates/`: mở bài, giới thiệu, nhà nhân vật) | Có | Chưa | Dựng sau khi có clip |
| 8 | Bài hát cả tuần («Leo's First Week»: lời, đề nhạc, karaoke) | Lời + đề xong, chờ API nhạc của Vidgen | Chưa có lời | Soạn lời tiếng Việt (nhân vật Bống), đề xuất nhạc; chạy nhạc khi Vidgen có API |
| 9 | Mô hình 3D nhân vật (khung xoay 360°) | Có (củ khoai, người phụ nữ) | Chưa | Chọn 2 nhân vật (Bống, Chú Út), sinh khung xoay sau khi có ảnh nhân vật |
| 10 | Bài nói (`talk/`) | Có | Chưa | Soạn theo khuôn English, lời tiếng Việt |
| 11 | Bài web trong khoá | Có | 7/7 bài có chữ; ảnh gắn 0/30 | vi-attach gắn tự động |

Thứ tự em làm: ảnh → sách lật → nguồn gốc → phim → bài hát → mô hình 3D → bài nói → AR. Phim phải chờ GPU 232 rảnh khỏi English (thầy dặn 06/12); mọi việc nặng chạy trên server, không chạy trên Mac.
