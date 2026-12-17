# SEO sách lật English Idioms (Book 1–36)

Thầy Lâm 17/12/2026: «cuốn sách này công khai nội dung, vì vậy hãy SEO cho nó thật tốt để người dùng đến với Limio».

## Hiện trạng trước khi làm
- Sách lật ở `/read/english-idioms` (Book 1) và `/read/english-idioms-<n>` (Book 2–36). Không có slug `english-idioms-book-1`.
- Route `/read` bắt đăng nhập (chuyển về `/signin`) và gửi `X-Robots-Tag: noindex, nofollow`; sách là HTML + ảnh trang, Google không đọc được chữ.
- Sitemap không có URL nào của sách; landing `/english-idioms` chỉ link tới `/read/…`.

## Quyết định
- **Giữ nguyên cổng đăng nhập của sách lật** (nút «Read Book n online» là lời mời, `rel="nofollow"`, route vẫn noindex): sách lật là sản phẩm có tranh, phim, âm thanh; mở cho khách là đổi chính sách truy cập của cả khoá (`publicAccess`), việc của thầy.
- **Đưa chữ thật của sách ra trang công khai**, đọc từ chính bài học của khoá (cùng nguồn với sách và trang thẻ flashcard, không có bản chép thứ hai):
  - `/english-idioms/book-<n>` (36 trang): tên Book, mọi bài, mọi thành ngữ (phiên âm, nghĩa, ví dụ), liên kết sang từng cụm, Book trước/sau, danh sách mọi Book.
  - `/english-idioms/book-<n>/<thành-ngữ>` (1059 trang = 35 × 30 + 9): nghĩa, phiên âm, ví dụ, mẹo luyện, chuyện nguồn gốc («Behind the words») kèm nguồn, phim/tranh của cụm.
- Chỉ có bản tiếng Anh (sách Anh–Anh) nên không khai hreflang; trang giới thiệu `/english-idioms` vẫn có hai bản en/vi.

## Tiêu chí (Given–When–Then)
1. **Trang Book.** Cho Book n (1–36) có bài đã đăng → `GET /english-idioms/book-n` trả 200 cho khách, có `<h1>`, canonical tự trỏ về mình, `robots` index/follow, Open Graph + Twitter, JSON-LD `BreadcrumbList` + `Book` (thuộc `Course` của khoá) + `ItemList`; chữ có đủ nghĩa và ví dụ của mọi cụm. Book ngoài 1–36 hay khoá chưa đăng → 404 và `noindex`.
2. **Trang thành ngữ.** `GET /english-idioms/book-n/<cụm>` trả 200 với `<h1>` là tên cụm, nghĩa, ví dụ; JSON-LD `DefinedTerm` + `BreadcrumbList` 4 cấp; link về Book, cụm trước/sau, các cụm cùng bài. Cụm không có → 404 và `noindex`.
3. **Sitemap.** Mọi trang Book và cụm có bài đọc được nằm trong `/sitemap.xml`, `lastmod` là ngày sửa thật của bài; bài ẩn/chưa đăng thì không có URL; không có `/read/…`.
4. **Liên kết chéo.** Trang giới thiệu `/english-idioms` có mục «Browse every Book» liên kết chữ tới cả 36 trang Book (bản en và vi).
5. **Không lẫn vào khu riêng tư.** `robots.txt` và middleware không chặn, không gắn noindex cho `/english-idioms/…`; `/read/…` vẫn noindex.
6. **Không bịa.** Số cụm, số bài đếm từ dữ liệu; câu «đọc sách lật cần tài khoản miễn phí» khớp luồng ghi danh tự động của route `/read`.

## Thêm Book/bài mới
- Bài thuộc Book nào do `lib/idiomsBooks.ts` quyết (Book 1 = `BOOK_1` trong `bookLinks.ts`; Book 2–36 = `idiomsBookLessons.json`, cùng bảng đã in mã QR trong sách). Thêm Book 37 trở đi ⇒ nâng `IDIOMS_BOOK_COUNT` và thêm bài vào bảng.
- Test `idiomsBooks.test.ts` bắt trùng đường dẫn giữa các cụm và Book thiếu bài.
- Ảnh chia sẻ lấy bìa sách lật (`idiomsCoverPage`), Book 1 dùng bìa riêng.

## Chưa làm / cần thầy
- Gửi lại sitemap trong Google Search Console (thầy tự bấm), xem Index Coverage vài ngày sau.
- Mở sách lật cho khách (một phần hay cả cuốn) cần đổi cờ truy cập; chưa làm.
- Ảnh và phim của cụm nằm dưới `/api/lesson-media/…` (robots chặn `/api/`), nên Google Hình ảnh không lập chỉ mục chúng; ảnh có `alt`, ảnh chia sẻ dùng bìa công khai. Mở `Allow` cho đường ảnh cần cân nhắc riêng.
