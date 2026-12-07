# Sách lật HSK

Dựng một **quyển** (một Chủ đề của khoá) thành sách lật đọc ở `limio.vn/read/<sách>`, dùng lại máy đọc lật và đường dẫn `/read`
của sách English Idioms (`../english-idioms/book/reader`, `src/app/read`, `src/lib/books.ts`). Bản mẫu đầu tiên: **HSK 1, Chủ đề 1**
(`/read/hsk-1`, khoá `hsk-1-goc`, 40 trang).

Khác sách Idioms: trang **không dàn tay**. Mỗi bài là chuỗi "đơn vị" (một lượt thoại, một thẻ từ, một khối chữ…); `paginate.js`
chạy trong trình duyệt, đo chiều cao thật rồi xếp vào từng trang khổ 190,5 × 235 mm. Chữ Hán Noto Serif SC, pinyin và chữ Việt Noto Sans.

## Đường dựng (việc nặng chạy trên server, không chạy trên Mac)

1. `export.sql` (psql chỉ đọc) → `chu-de-1.json`. Khoá bảo vệ (HSK 1, HSK 3) trả 403 khi tải ảnh qua web: chép ảnh bằng `fetch-images.ts`.
2. `npx tsx scripts/content/hsk-book/build-book.ts --source chu-de-1.json --assets <ảnh> --out <dựng>` (nhẹ) → `book.html`, `quiz.json`, `ui.json`.
3. `render.py <dựng>` (server có Playwright, ví dụ image `vidgen-render:2` trên 232): xếp trang, chụp `pages/NN.jpg`, ghi `book.json`, `read.json`, `book.pdf`.
   Dừng với mã lỗi nếu trang tràn chữ, thiếu phông hay hỏng ảnh.
4. `python3 ../english-idioms/book/assemble.py <dựng> <thư mục rỗng> <sách lật> <dựng>/ui.json` → `index.html`, `xem.html`, `pages/`, `art/`.
5. `try_reader.py <sách lật> <ảnh chụp>` (Playwright): lật trang, chữ lớn, điện thoại, không lỗi JS.
6. `npx tsx scripts/upload-book.ts hsk-1 <sách lật>` ở nơi có DATABASE_URL, S3_* của web. **Đưa lên trước khi deploy** bản có dòng `"hsk-1"` trong
   `books.ts`: từ lúc deploy, trang khoá HSK 1 hiện nút «Đọc sách» cho người xem được khoá.

## Giới hạn của bản mẫu

- Không có tiếng đọc và không có phim trong sách: mỗi bài có ô «Làm bài trên web» mở khoá `hsk-1-goc` (luyện tập, nghe hội thoại, chấm điểm).
  Nút Quiz của máy đọc Idioms bị ẩn (`ui.json`).
- Khoá lưu trạng thái đọc (`localStorage`) đổi tiền tố thành `hsk<cấp>-q<quyển>-` vì mọi sách cùng địa chỉ limio.vn.
- Bảng phân bố nội dung của cả khoá (trong Bài mở đầu) được cắt khỏi quyển.
- Chưa có mã QR cho bản in; trang cuối mỗi bài chỉ có ô liên kết.
