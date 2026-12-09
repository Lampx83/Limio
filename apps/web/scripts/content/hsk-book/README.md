# Sách lật HSK

Dựng một **quyển** (một Chủ đề của khoá) thành sách lật đọc ở `limio.vn/read/<sách>`, dùng lại máy đọc lật và đường dẫn `/read`
của sách English Idioms (`../english-idioms/book/reader`, `src/app/read`, `src/lib/books.ts`). Bản mẫu đầu tiên: **HSK 1, Chủ đề 1**
(`/read/hsk-1`, khoá `hsk-1-goc`, 40 trang).

Khác sách Idioms: trang **không dàn tay**. Mỗi bài là chuỗi "đơn vị" (một lượt thoại, một thẻ từ, một khối chữ…); `paginate.js`
chạy trong trình duyệt, đo chiều cao thật rồi xếp vào từng trang khổ 190,5 × 235 mm. Chữ Hán Noto Serif SC, pinyin và chữ Việt Noto Sans.

## Đường dựng (việc nặng chạy trên server, không chạy trên Mac)

1. `export.sql` (psql chỉ đọc) → `chu-de-1.json`. Khoá bảo vệ (HSK 1, HSK 3) trả 403 khi tải qua web: chép bằng script đọc kho trên 224
   (`run-ts.sh`): `fetch-images.ts` (ảnh), `fetch-audio.ts` (tiếng đọc từ/câu/lời thoại → `audio/*.mp3`), `fetch-films.ts` (phim bài khoá → `films/*.raw.mp4`).
2. Trên 232 (ffmpeg): mp3 → `hear-<khoá>.mp4` (AAC trong mp4, vì kho sách không nhận mp3); phim nén 720p `films/<mã>.mp4` + ảnh chờ `<mã>.jpg`
   (`hsk<cấp>q<quyển>l<số bài>`).
3. `npx tsx scripts/content/hsk-book/build-book.ts --source chu-de-1.json --assets <ảnh> --audio <hear> --films <phim> --out <dựng>` (nhẹ) →
   `book.html`, `quiz.json`, `ui.json`. Mỗi bài có mã QR (`/q/hk1q1l<n>`, bookLinks.ts) và trang ôn (viết lại nghĩa, câu), cuối quyển có chỉ mục theo pinyin.
4. `render.py <dựng>` (server có Playwright, image `vidgen-render:2` trên 232): xếp trang, chụp `pages/NN.jpg`, ghi `book.json` (vùng bấm: Nghe, phim, liên kết, ô viết),
   `read.json`, `book.pdf`. Dừng với mã lỗi nếu trang tràn chữ, thiếu phông hay hỏng ảnh. `../english-idioms/book/shrink_pdf.py` nén PDF 13 MB → 3 MB.
5. `python3 ../english-idioms/book/assemble.py <dựng> <thư mục phim> <sách lật> <dựng>/ui.json` → `index.html`, `xem.html`, `pages/`, `audio/`, `videos/`, `posters/`;
   chép `book-small.pdf` thành `<sách lật>/book.pdf` (nút PDF).
6. `try_reader.py <sách lật> <ảnh chụp>` (Playwright): lật trang, chữ lớn, bấm Nghe (đúng tệp audio), bấm phim (đúng tệp video), ô viết còn sau F5, nút PDF, không lỗi JS.
7. Trên 224: `run-ts.sh upload-book-raw.ts hsk-1 <sách lật>` (hoặc `scripts/upload-book.ts hsk-1 <sách lật>` ở nơi có DATABASE_URL, S3_*).
   **Đưa lên trước khi deploy** bản có dòng `"hsk-1"` trong `books.ts`: từ lúc deploy, trang khoá HSK 1 hiện nút «Đọc sách» cho người xem được khoá.

## Giới hạn hiện tại

- Mới có HSK 1 Quyển 1 (chủ đề 1, 6 bài, 50 trang). Phim chỉ ở 3 bài khoá có video; bản in thay vùng bấm bằng ảnh chờ có nút phát.
- Chưa có phần «động» như Idioms: chân dung cử động, bài hát/karaoke, tranh trôi; chưa có chấm phát âm, ôn theo trí nhớ, thử thách tuần.
- Nút Quiz của máy đọc Idioms bị ẩn (`ui.json`); bài tập luyện ở khoá `hsk-1-goc`.
- Khoá lưu trạng thái đọc (`localStorage`) đổi tiền tố thành `hsk<cấp>-q<quyển>-` vì mọi sách cùng địa chỉ limio.vn.
- Bảng phân bố nội dung của cả khoá (trong Bài mở đầu) được cắt khỏi quyển.
