# Ống kính thành ngữ (AR trên tranh sách, Book 1 English Idioms)

Chĩa camera điện thoại vào tranh của một thành ngữ trong sách (in hoặc đang mở trên màn hình khác): phim của thành ngữ
chạy đè lên đúng bức tranh; tranh chưa có phim thì hiện thẻ nghĩa trên tranh. Chạy trong trình duyệt, không cài ứng dụng.
Trang: `/learn/<slug>/ar`.

| # | Cho trước | Khi | Thì |
|---|---|---|---|
| AC1 | Người đã ghi danh | mở trang | thấy nút chọn bài và «Bật camera»; chưa bấm thì không đụng camera |
| AC2 | Camera bị chặn / máy không mở được | bấm bật | báo cách cho phép / báo không mở được |
| AC3 | Tranh của mục có phim | camera thấy tranh | phim đè lên tranh, tự chạy không tiếng; có nút bật tiếng |
| AC4 | Tranh của mục chưa có phim | camera thấy tranh | thẻ tên và nghĩa trên tranh; có nút nghe |
| AC5 | Đang thấy tranh | mất dấu | gỡ lớp đè, dừng phim, giữ nghĩa ở dưới |
| AC6 | Soi trúng một thành ngữ | | ghi `ar.target.found` (chỉ mã, không chữ), một lần mỗi thành ngữ mỗi ngày |
| AC7 | Đang mở camera | tắt, đổi bài, rời trang | camera tắt hẳn |

**Riêng tư:** khung hình camera chỉ xử lý trên máy người dùng; máy chủ chỉ nhận mã thành ngữ đã soi trúng.

**Thư viện:** mind-ar 1.2.5 (MIT, github.com/hiukim/mind-ar-js), giữ nguyên ba tệp đã đóng gói và giấy phép ở
`apps/web/public/vendor/mind-ar-1.2.5/`; tải từ npm, đã đối chiếu mã sha512 với sổ npm. Không thêm gói phụ thuộc.

## Dựng lại tệp nhận diện (khi tranh đổi)

Tệp `.mind` gắn với đúng bức tranh: đổi tranh thì bức đó không còn được nhận ra cho tới khi dựng lại. Chạy trên máy chủ:

1. `export-pictures.ts english-idioms <ra>` (cần DB và kho tệp của web) → tranh và `plan.json`.
2. Trong ảnh `mcr.microsoft.com/playwright/python`: `python3 compile.py <tranh> <public/vendor/mind-ar-1.2.5> <ra>`.
3. Đóng gói mã trang: `esbuild src/components/ar/engine.ts --bundle --format=esm --alias:@=./src
   --define:process.env.NEXT_PUBLIC_BASE_PATH='""' --outfile=<engine>/engine.js`, rồi
   `python3 verify.py <tranh> <public> <ra> <engine>`.
4. Chép `.mind` vào `apps/web/public/ar/english-idioms/`, cập nhật `src/lib/ar/targets.json` theo `plan.json`.

## Đã thử và chưa thử

- 06/12/2026, camera giả (khung vẽ đặt tranh nghiêng 7° trên nền mặt bàn): nhận đúng 31/31 tranh, bốn góc lệch
  0,5–4,3 điểm ảnh trên khung 640×480; không nhận nhầm tranh bài khác (0/5 lượt đối chứng).
- **Chưa thử** trên điện thoại thật: sách in, giấy bóng, thiếu sáng, soi màn hình máy tính, Safari trên iPhone.
