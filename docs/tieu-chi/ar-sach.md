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
| AC3b | Thành ngữ có mô hình 3D (`src/lib/ar/models3d.json`, trường `model`) | camera thấy tranh | mô hình đứng trên tranh thay cho phim, nhìn góc nào cũng không lộ gầm; có nút «Cho cử động» và nút đổi sang phim |
| AC3c | Máy không vẽ được 3D | camera thấy tranh | dùng vòng quay dựng sẵn nếu có, không thì chiếu phim |
| AC5 | Đang thấy tranh | mất dấu | gỡ lớp đè, dừng phim, giữ nghĩa ở dưới |
| AC6 | Soi trúng một thành ngữ | | ghi `ar.target.found` (chỉ mã, không chữ), một lần mỗi thành ngữ mỗi ngày |
| AC7 | Đang mở camera | tắt, đổi bài, rời trang | camera tắt hẳn |

**Riêng tư:** khung hình camera chỉ xử lý trên máy người dùng; máy chủ chỉ nhận mã thành ngữ đã soi trúng.

**Thư viện:** mind-ar 1.2.5 (MIT, github.com/hiukim/mind-ar-js), giữ nguyên ba tệp đã đóng gói và giấy phép ở
`apps/web/public/vendor/mind-ar-1.2.5/`; tải từ npm, đã đối chiếu mã sha512 với sổ npm. Mô hình 3D dùng three (MIT), chỉ nạp khi có mô hình cần vẽ.

## Mô hình 3D

Mỗi mô hình là một hàm trong `src/lib/ar/idiomModels.js`, dựng bằng công thức (không có tệp lưới hay ảnh kèm). Thêm một mô hình:
viết hàm, khai góc nhìn trong `components/ar/stage3d.ts`, thêm mã vào `ModelKey`, thêm mục vào `models3d.json` kèm ảnh chụp
960×720 ở `public/ar/english-idioms/3d/<mã>.webp` (dùng lúc đang dựng, khi máy không vẽ được, và làm ảnh xem trước của link).
Trang AR và trang riêng `/3d/<khoá>/<mã>` tự có mô hình mới. Mỗi trang chỉ dựng một mô hình một lúc.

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
- 22/12/2026, camera giả: 30/30 tranh trong sách lật Book 1 nhận đúng, dưới nửa giây; tranh trên trang bài học (bản vẽ khác
  tranh sách) không nhận được bức nào (0/30), vì tệp nhận diện hiện dựng theo tranh sách. Bốn mô hình 3D đứng đúng trên tranh khi nhìn
  thẳng và khi nhìn chếch 30–45°.
- **Chưa thử** trên điện thoại thật: sách in, giấy bóng, thiếu sáng, soi màn hình máy tính, Safari trên iPhone.
