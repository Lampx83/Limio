# Sách lật Book 1 ↔ bài web: bảng đối chiếu (06/12/2026)

Thầy Lâm: cái gì có trong sách lật cũng phải có trên bài web và ngược lại, trừ những gì không hợp lý. Nguồn so: `source/book1.json`
(chữ bài web xuất từ DB), `layout.ts`/`volume.ts` (trang sách) và bài thật trên limio.vn (DB 224).

| Nội dung | Sách | Web | Quyết định |
|---|---|---|---|
| Mục tiêu bài, Guess first, 6 thành ngữ (nghĩa, ví dụ, mẹo, chuyện nguồn gốc), Quick review, Say it/Try speaking, quiz | có | có | giống nhau (cùng nguồn) |
| Hồ sơ nhà Rosie, «Start here» | có | có | giống nhau |
| Phim Rosie từng thành ngữ + video mở bài | khung phim (khi bài đủ phim) | có | đã giống; sách tự dựng lại khi có bài ráp xong (`auto_book.py`) |
| Tiếng đọc từng thành ngữ | **thiếu** | có | **đã thêm**: nút «Hear it» trên trang thành ngữ của sách lật (bản online), tải bằng `hear_audio.py`; bản in đã có mã QR «Hear it and practise» |
| Tóm tắt bài (Summary) | **thiếu** | có | **đã thêm** vào trang «Come back after a day» của mỗi bài |
| Dấu AR + liên kết ống kính ở từng thành ngữ (30 tranh) | có | **thiếu** (chỉ có trang `/learn/english-idioms/ar`) | **đã thêm** vào bài web: mỗi thành ngữ một dòng 📷 AR kèm trang trong sách và liên kết ống kính |
| «Đọc thêm» (nguồn/từ điển) từng thành ngữ | có (trang «Where to read more», 6 mã QR) | chỉ thành ngữ có chuyện nguồn gốc | **đã thêm** liên kết từ điển (`lookups.json`) cho thành ngữ chưa có nguồn ngoài |
| Hình 3D xoay 360° (khoai, Claire) | không (có tranh AR) | có (trang AR) | giữ riêng: 3D chỉ hợp màn hình |
| «Your sentences», «Come back after a day» (viết lại từ nghĩa), «Heard in the wild», «Words I keep», «Idioms I want to use this week» | trang viết tay (bản online có ô gõ) | không có | **không đưa lên web**: là sổ tay giấy; web đã có Guess first, Quiz luyện tập, «Try speaking, try writing» và diễn đàn cho việc tương tự |
| «Your review plan» | trang kế hoạch ôn | không | không đưa lên web: kế hoạch theo trang giấy; web có ôn tập của nền tảng |
| Mục lục, chỉ mục thành ngữ, «This book talks to your phone», «Thirty pictures», trang bìa, giới thiệu sách | có | không | không hợp lý trên web (điều hướng của trang in) |
| Gia sư AI, diễn đàn, điểm thưởng/huy hiệu | không | có | không hợp lý trong sách |
| Bài hát «Leo's First Week» | chưa có | chưa có | chờ Vidgen có API nhạc; có audio thì đưa audio vào cả hai, sau thay bằng video |

Chưa xác minh: bài web ở máy chủ HUST (`limio.hust.edu.vn`, DB riêng) chưa được cập nhật khối AR/đọc thêm; việc này chạy tay như bài ở limio.vn
(`web-parity.ts`) khi thầy cần.
Cách chạy lại phần web: chép `web-parity.ts`, `webParity.ts`, `lookups.json`, `source/book1.json`, `../ar/book-pictures.json` sang `english-idioms/` của 224,
rồi `docker exec -w /app/apps/web idiom-video-en npx tsx scripts/content/english-idioms/book/web-parity.ts --backup /idiom-home/parity-backups [--dry-run]`.
| «Song studio» (điền từ có phụ đề bật/tắt, karaoke), điểm «nói rõ» + nghe lại giọng | có (chỉ ở sách lật online) | không có | **không đưa lên web** (09/12/2026, góp ý thầy Báu): cần video nền không chữ + mốc từng chữ (`studio_assets.py`); web đã có phòng nói «Speak with Rosie» |
| Tab «Dictation» (nghe câu thoại trong phim rồi gõ lại, chấm từng chữ) | có (chỉ ở sách lật online, dưới phim bài học) | không có | **không đưa lên web** (09/12/2026, góp ý thầy Báu): câu và mốc giờ lấy từ phụ đề .vtt của phim lúc ráp sách; bài web chưa có chỗ chứa. Nếu sau này đưa lên web thì dùng lại `FlipCore.dictate`. |
