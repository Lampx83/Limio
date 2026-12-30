# Giao diện giảng viên Limio — sự thật đã kiểm chứng (cập nhật 2026-10-19)

Nguồn duy nhất để viết khoá "Hướng dẫn sử dụng Limio" và để làm tri thức cho trợ lý Limio ở trang chủ
giảng viên (`apps/web/src/lib/teacherAssistantGuide.ts`). Mỗi dòng dưới đây đã đối chiếu với mã nguồn
`apps/web/src`. **Khi giao diện đổi, sửa tệp này trước rồi mới sửa bài và kho hướng dẫn của trợ lý.**
Đường dẫn trong ngoặc là chỗ để kiểm lại.

**Phiên bản.** Bản gốc 2026-10-03. Bản này (2026-10-19) rà lại toàn bộ theo mã nguồn sau các đợt thay đổi
từ 03/10 đến 19/10: tổ chức thi làm lại (A5.3), chấm bài và nộp nhóm, tạo bài học từ tài liệu bằng AI,
ngoại ngữ (LANG), vấn đáp AI, Limio-Live, Hoạt động nhanh, trợ lý Limio. **Các phần mới (mục 11 trở đi và
những chỗ ghi "mới") được đối chiếu bằng đọc mã, chưa xem bằng mắt trên giao diện.** Mục "Điều chỉnh theo
ảnh chụp thật" ở cuối là của 2026-10-03; chỗ nào xung đột với phần trên thì theo phần trên.

Số mục 1–10 giữ nguyên chủ đề như bản cũ để các tài liệu đang trỏ tới còn đúng; phần mới đánh số từ 11.

## Quy ước khi viết (user chốt 2026-10-03)

- Câu **đủ chủ ngữ và vị ngữ**, từ ngữ dễ hiểu.
- Xưng **"thầy/cô"** với người đọc. Không dùng "bạn".
- **Không trộn tiếng Anh với tiếng Việt.** Dùng: bài kiểm tra (quiz), bài tập
  (assignment), tiêu chí chấm (rubric), phản hồi (feedback), bảng theo dõi
  (dashboard), xuất bản (publish), chương (module), bài học (lesson).
- Hình giao diện là **ảnh chụp thật** (user đổi ý 2026-10-03, trước đó chọn mockup). Bài đặt
  chỗ ảnh bằng `shot()`; ảnh chụp bằng `capture/shoot.mjs` với tài khoản mẫu. Ảnh sẽ còn chữ
  tiếng Anh của giao diện (Publish, Assignment…) cho tới khi đổi nhãn — phần chữ của bài
  vẫn viết thuần Việt và chú thích rõ nút nào trên ảnh.
- Cuối bài là mục **"Thử ngay"**: một việc làm được trong khoảng 2 phút ở khoá của
  chính thầy/cô.
- Khi hướng dẫn, **ghi đúng tên nút như trên màn hình** (kể cả còn tiếng Anh) để giảng viên tìm được.

## Bảng đổi tên: giao diện đang ghi gì, khoá mẫu viết gì

Giao diện thật còn nhiều nhãn tiếng Anh. Khoá mẫu viết thuần Việt, nên **nên đổi
nhãn trong giao diện cho khớp** (việc riêng, chưa làm).

| Giao diện đang ghi | Khoá mẫu viết |
|---|---|
| Publish (nút) | Xuất bản |
| Module / "Tạo module" / "Tên module" | Chương |
| lesson / "Tạo lesson" / "Tên lesson" | Bài học |
| Quiz / "+ Thêm quiz" | Bài kiểm tra |
| Assignment | Bài tập |
| Forum Q&A | Diễn đàn hỏi đáp |
| Rubric chấm điểm | Tiêu chí chấm |
| Learner Insights | Nắm kiến thức |
| Level / Category | Trình độ / Lĩnh vực |
| skill (trong ô tìm; "Skill tracked", "Coverage theo skill") | chủ đề |
| Vote (menu, trình sửa) · "Bình chọn" (trang chia sẻ) · Poll (Hoạt động nhanh) | Bình chọn |
| Padlet (Hoạt động nhanh) · "Dán Note" (loại slide) | Bảng ý tưởng |
| Whiteboard · "Bảng trắng" (trang chia sẻ) | Bảng trắng |

## 1. Thanh điều hướng của giảng viên (`components/InstructorLeftMenu.tsx`)

Cột biểu tượng bên trái, bấm một mục thì hiện danh sách của mục đó:

**Cột trái chỉ có BIỂU TƯỢNG** (không có chữ); tên mục hiện khi rê chuột (Tooltip). Bấm một
biểu tượng thì cột thứ hai liệt kê chức năng; cột này gấp/mở được. Thanh trên cùng có logo, nút "Đấu
trường" (ẩn khi đang ở trang thi), chuông thông báo và nút tên tài khoản. Thứ tự biểu tượng: bảng ô vuông
(Trang chủ), mũ cử nhân (LMS), bảng trình chiếu (Limio-Live), người máy (Vấn đáp AI), chữ A+ (Kiểm tra
đánh giá), cúp (Đấu trường), biểu đồ cột (Phân tích và Báo cáo).

1. **Trang chủ** → `/instructor/dashboard` (chú giải khi rê chuột: "Tìm kiếm nhanh, hỏi Lily và khoá học gần đây")
2. **LMS** ("Bài giảng Elearning"): Khoá học của tôi · **Assignment** · **Lịch dạy** (mới, `/instructor/lich-day`) ·
   **Forum Q&A** (nhãn menu nguyên văn, còn tiếng Anh)
3. **Limio-Live** ("Dạy học trực tiếp"), chia 4 nhóm nhỏ: "Slide tương tác" (Slide của tôi) ·
   "Hoạt động nhanh" (Vote, Word Cloud, Padlet, Draw-it, Whiteboard) · "Điều hành lớp học" (Đếm ngược,
   Gọi tên, Phân nhóm, Gameshow). Cần quyền `limio_live.access`. Tài khoản miễn phí thấy nhãn nhỏ
   "Premium"/"Trial" (tooltip "Tài khoản miễn phí được dùng thử tính năng này") ở Limio-Live và Vấn đáp AI.
   *Không nhắc:* "Thư viện mẫu", "Template", "Soạn kịch bản" (còn "đang phát triển", không bấm được).
4. **Vấn đáp AI** → Phòng vấn đáp (cần quyền `ai_oral.access`)
5. **Kiểm tra đánh giá**: Bắt đầu · Ngân hàng câu hỏi · Thiết kế đề thi · Tổ chức thi · **Lịch sử thi**
   (mới, `/instructor/exam-history`)
6. **Đấu trường** → Đấu trường của tôi
7. **Phân tích và Báo cáo**: Nắm kiến thức (và "Token AI" khi quản trị viên đã mở trang — mặc định bị
   khoá, trang trả 404 khi khoá)
   Cùng nhóm còn mục **"Gói tài khoản"** (`/me/goi`), chỉ hiện khi Limio đã bật tầng gói (xem mục 19).
   *Không nhắc:* "Analytics và Báo cáo" chỉ dành cho nhà nghiên cứu.

Menu người dùng: Tổng quan của tôi, Cài đặt tài khoản, Quản trị trường (OrgAdmin) (chỉ admin trường),
Đăng xuất. Người chỉ làm giám thị (không dạy khoá nào) thấy menu rút gọn một mục "Giám sát phòng thi"
(`/instructor/my-rooms`).

## 2. Khoá học

**Lối vào:** giảng viên chưa có khoá thấy nút "+ Tạo khoá đầu tiên" ở trang chủ;
còn lại vào "Khoá học của tôi" → "+ Tạo khóa học" (`/instructor/courses`).

**Biểu mẫu "Tạo khóa học mới"** (`/instructor/courses/new`, khung "Thông tin course"). Dòng phụ: "Khởi tạo
nháp — bạn có thể bổ sung module, lesson, quiz ở bước tiếp theo." Các ô theo thứ tự:
Tiêu đề (bắt buộc, tối đa 200 ký tự; gợi ý "Ví dụ: Đại số cơ bản") · Mô tả (bắt buộc, soạn được định dạng;
gợi ý "Khóa học này dành cho ai? Học xong sẽ làm được gì?") · Level: Cơ bản / Trung cấp / Nâng cao ·
Ngôn ngữ: Tiếng Việt / English · Category (không bắt buộc) · (ô **"Bật cá nhân hoá học tập"** chỉ nhà nghiên cứu thấy) · nhóm
"Ai vào được khoá này": **"Mở — ai cũng tự đăng ký được"** hoặc **"Chỉ vào bằng link mời lớp"**. Nút:
"Hủy", "Tạo và tiếp tục". Trang **không còn** khối "khoá mẫu ngoại ngữ" (đã gỡ 2026-10-10).

**Sau khi tạo:** hệ thống tự dựng sẵn **3 chương × 3 bài học** tên "Module 1..3",
"Bài học 1..3" và mở thẳng tab Nội dung. Các tên này **vẫn nằm đó nếu xuất bản mà
không sửa** (hệ thống không kiểm tra khoá rỗng) — nên nhắc thầy/cô đổi tên hoặc xoá.

**Trình soạn khoá** (`/instructor/courses/[id]`):
- Đầu trang: "← Khóa của tôi", nhãn trạng thái (Nháp / Đã publish / Lưu trữ), nút
  xanh **Publish**, nút **"Chế độ đứng lớp"** (mở bài ở tab mới, chế độ giảng viên; ở khoá ngoại ngữ nút này đổi tên thành **"Chiếu lớp"** và mở slide tự dựng từ bài, kèm nút **"Màn giảng viên"** mở cửa sổ riêng có đồng hồ và màn kế tiếp (Slide không hiện ghi chú giảng viên) để thầy/cô đặt ở màn hình của mình, còn cửa sổ Slide đưa sang máy chiếu).
- Các tab theo thứ tự: **Tổng quan · Nội dung · Lớp học · Học viên · Grade · Phân tích · Gamification**
  (Lớp học đứng TRƯỚC Học viên). Khoá còn nháp chỉ hiện Tổng quan và Nội dung. "Phân tích" chỉ dành cho
  nhà nghiên cứu — không nhắc.
- **Tổng quan** là bản tóm tắt chỉ đọc (Level, Ngôn ngữ, Category, Giá, thẻ "Chế độ": "LMS thường" /
  "AI Feedback" / "Ngoại ngữ (4 kỹ năng)") kèm nút "Sửa". Biểu mẫu "Sửa" có: ô **"Cá nhân hoá học tập"**
  (chỉ nhà nghiên cứu thấy; giảng viên thường không thấy ô này và bảng "Sẵn sàng cá nhân hoá" ở Tổng quan), ô **"Chế độ ngoại ngữ"** (mới; xem mục 12), "Giá khoá học"
  (mặc định VND, "Nhập số nguyên (đồng). Ví dụ: 299000."; chỉ khi chọn USD mới nhập theo cent, "999 = $9.99";
  để trống = miễn phí; chỉ hiện với khoá "Mở"; khoá có giá sinh mã kích hoạt sau khi lưu), ô chọn
  **"Công khai — xem được không cần đăng nhập"** (chỉ có tác dụng sau khi xuất bản; tiến độ, ghi chú,
  thảo luận, bài kiểm tra và trợ lý AI vẫn đòi đăng nhập), nút "Lưu và tiếp tục", mục "Giảng viên" (Chủ
  khóa / Đồng giảng viên / GV không chỉnh sửa / Trợ giảng; nút **"Gỡ"** hiện hộp xác nhận nói rõ người đó đang phụ trách mấy lớp, mấy buổi sắp tới, mấy khung giờ, và cho chọn chuyển các việc đó cho giảng viên khác hoặc để trống) và "Hành động khóa" (Duplicate, Archive khi đã
  xuất bản, Delete chỉ chủ khoá).
- **Xuất bản**: khoá là nháp cho tới khi bấm Publish; xong nút biến mất. Khi bật
  cá nhân hoá, xuất bản sẽ tự gắn chủ đề cho các bài học.
- **Khoá mẫu** không do giảng viên tạo: quản trị viên đánh dấu một khoá đã xuất
  bản + công khai; giảng viên chưa có khoá thấy "Xem khoá mẫu" ở trang chủ.

## 3. Chương, bài học, khối nội dung

- Tab **Nội dung**: tiêu đề "Modules"; nút "Xem trước"; "Gập hết" / "Mở hết"; ô
  tìm "Tìm bài học…".
- **Xem như học viên**: nút "Xem trước" cạnh tiêu đề "Modules" mở trang khoá đúng như học viên thấy, ở tab mới.
  Khi đang mở một bài học, cạnh tên bài có nút **"Xem như học viên"** mở riêng bài đó (ở khoá bật khung bài học, trang xem thử cũng có thanh bài bên trái và cột AI/Ghi chú bên phải như học viên đã ghi danh) (chỉ tên bài và nội dung)
  ở tab mới; trang soạn giữ nguyên. Bài đang ẩn thì nút này mờ đi (học viên cũng không thấy bài), bật lại ở menu
  "⋮" → "Hiện bài này". Trang bài nộp và trang chấm không có nút này.
- **Thêm chương**: ô nhập (gợi ý "Ví dụ: Phương trình bậc 1") + nút "Tạo". Sửa
  chương: "Sửa module" có ô tên và ô **Order** (số thứ tự). **Chương không kéo thả
  được** — đổi thứ tự bằng ô số. Ngoài ra có: ẩn/hiện, khoá, xoá chương.
- **Thêm bài học**: "Tên lesson", "Mô tả ngắn (optional)", nút "Tạo lesson". Menu "⋮" của bài trong trang
  bài: Hiện bài này · Khoá nội dung · Cho xem thử · Nhân bản bài · Chuyển lên · Chuyển xuống · Chuyển sang
  module khác · Xóa bài học.
- **Khối nội dung** trong bài: bấm "+ Thêm hoạt động/tài nguyên" → hộp thoại "Thêm hoạt động/tài nguyên"
  có ô tìm "Tìm hoạt động...", bộ lọc Tất cả / Tài nguyên / Hoạt động.
  - *Tài nguyên (13):* **Văn bản — AI hỗ trợ** (nhãn nhỏ "AI supported"; mô tả "Tải Word, PDF hoặc dán văn
    bản — AI lập dàn ý, bạn chốt rồi AI viết bài") — **mở sang trang riêng, xem mục 11** · Richtext editor
    ("Soạn trực tiếp — in đậm, danh sách, ảnh, bảng, không qua AI") · **Ghi chú giảng viên** (chỉ giảng viên
    thấy, học viên và bản in không thấy) · Markdown (gõ thô) · **Video** (liên kết
    YouTube/Vimeo/Loom/Wistia/Bunny/Mux hoặc tải tệp, tối đa 100 MB; có thể chèn câu hỏi giữa video) ·
    **Audio (bài nghe)** (mp3/m4a/OGG/WebM, tối đa 50 MB; mục 12) · **Từ vựng (bảng từ)** (mục 12) ·
    **Hội thoại** (mục 12) · PDF (tối đa 50 MB) · **File đính kèm** (tải lên tối đa 10 MB hoặc dán link) ·
    Link ngoài · Embed · HTML tự tải lên (tối đa 10 MB).
  - *Hoạt động (5):* Quiz · Assignment · SCORM (1.2, tệp .zip) · H5P · LTI (1.3).
  - Các khối trong bài kéo thả để đổi thứ tự (tay cầm "Kéo để sắp xếp").
  - **Không có** khối "Slide bài giảng" trong hộp này.
  - Khối "Markdown" vẫn là ô gõ thô. Muốn đưa văn bản có sẵn vào bài thì dùng luồng "Tạo bài từ tài liệu"
    (mục 11), nhận cả tệp .md.

## 4. Bài kiểm tra trong bài học

- Thêm bằng "+ Thêm quiz" → "Tạo quiz" → "Mở trình soạn".
- Trình soạn có các nút: "Cài đặt", "AI import", "Excel import", "Nhập thủ công",
  danh sách "Câu hỏi (n)". (Trình soạn của giảng viên không đổi từ 2026-10-03.)
- **Cài đặt:** Thời gian làm bài · Số lần làm · Hạn mở · Hạn đóng · "Cách tính điểm
  khi làm nhiều lần" (Cao nhất / Lần cuối / Trung bình; chỉ hiện khi cho làm nhiều lần). Mỗi cài đặt có
  công tắc; tắt thì là "Không giới hạn" / "Mở ngay" / "Không có hạn". Có thêm "Lịch theo lớp" (xem mục 7).
  **"Độ khó (1 dễ – 5 khó)" và "Đánh giá độ tự tin" chỉ hiện với tài khoản nhà nghiên cứu** — không nhắc cho
  giảng viên thường.
- **Luồng thêm:** bấm "+ Thêm quiz", gõ tên, bấm "Tạo quiz" thì hệ thống tự mở trang trình soạn;
  "Mở trình soạn" chỉ có ở bài kiểm tra đã tạo.
- **Nhập hàng loạt** ("AI import", "Excel import"): chỉ nhận 5 dạng (trắc nghiệm, đúng/sai,
  sắp xếp, ghép cặp, điền khuyết); AI nhận tối đa 20.000 chữ, Excel tối đa 500 câu một lần; cả
  hai có bước xem trước.
- **9 dạng câu hỏi:** Trắc nghiệm · Đúng / Sai · Điền khuyết · Sắp xếp thứ tự ·
  Ghép cặp · Đáp án dạng số · Tự luận · Trả lời ngắn · Kéo thả từ/câu.
- *Phía học viên (đổi 2026-10-08):* màn làm quiz là trang riêng (bản đồ câu hỏi, "Đánh dấu", "Câu trước" /
  "Câu sau", hộp xác nhận khi nộp có số câu thiếu); đáp án lưu ngay khi chọn ("Đã lưu lúc …"); hết giờ tự
  nộp. Trang kết quả có khung "Xem lại từng câu" và nút hỏi trợ giảng ở câu sai.

## 5. Kiểm tra đánh giá (hệ thống riêng với bài kiểm tra trong bài học)

Ba bước ở trang **Bắt đầu** (`/instructor/assessment`, tiêu đề "Kiểm tra đánh
giá"): Bước 1 Ngân hàng câu hỏi · Bước 2 Thiết kế đề thi · Bước 3 Tổ chức thi.
Bước 1 có thể bỏ qua nếu soạn câu hỏi thẳng trong đề. (Chữ Bước 3 ở trang này còn nói "đợt thi chính thức
gồm nhiều ca" — đã lỗi thời, đừng lặp lại.)

**Ngân hàng câu hỏi** (`/instructor/question-banks`):
- "+ Tạo ngân hàng mới": "Tên ngân hàng" + "Phạm vi" (Riêng tư — chỉ mình thầy/cô,
  hoặc chia sẻ với đồng giảng viên của một khoá).
- Trong ngân hàng: thêm bằng dán chữ cho AI định dạng, nhập Excel (.xlsx), hoặc
  "+ Nhập thủ công". Bảng có các cột: Mã câu · Câu hỏi · Chủ đề · Loại · Trạng thái ·
  Thẩm định · Tư duy · Độ khó · Cập nhật · Đợt thi (cột này nay hiểu là số lần câu đã dùng; không nêu).
  Thẩm định: Chưa thẩm định / Đã duyệt / Cần sửa. Có xuất bản và lưu trữ hàng loạt. Ngân hàng **không có**
  ô rubric.
- 10 loại: TN 1 đáp án · TN nhiều đáp án · Đúng / Sai · Điền khuyết · Trả lời ngắn ·
  Tự luận · Sắp xếp · Ghép cặp · Điền số · Kéo thả.

**Thiết kế đề thi** (`/instructor/exams`):
- "+ Tạo bài thi mới" hoặc "+ Tạo đề không gắn khoá học". Mỗi đề có tab Tổng quan,
  Nội dung. "+ Thêm câu hỏi" → "Lấy câu hỏi từ đâu?" → "AI import", "Ngân hàng câu hỏi",
  "Nhập thủ công", "Excel import" hoặc "Word import" (file .docx theo file mẫu: đủ 10 dạng câu,
  ảnh và đoạn văn; có bước xem trước, nút "Tải file mẫu"). Lấy từ ngân hàng có 3 cách: "Chọn nhanh theo tiêu chí", "Chọn thủ công",
  "Theo ma trận đề thi". Đề chia "Phần" (ví dụ "Phần 2 - Tự luận").
  Bài đọc kèm câu hỏi: ở tab Nội dung, nút "Thêm bài đọc" cạnh "Thêm câu hỏi" (cũng có thẻ "Bài đọc + câu hỏi"
  ở màn hình "Chọn loại câu hỏi" và mục "Thêm đoạn bài đọc (đọc hiểu)" trong menu "⋯") mở trình soạn đoạn; tạo đoạn xong
  thì bấm "+ Thêm câu hỏi vào đoạn này" trong thẻ của đoạn.
- **Hai mức Cơ bản / Nâng cao.** *Cơ bản* là trình hướng dẫn 3 bước: "Chọn nội dung
  cần kiểm tra" → "Cấu hình đề" (Số câu hỏi, Thời gian làm bài, "Đề này dành cho",
  "Tỉ lệ mức tư duy") → "Phát đề cho học sinh" (Một đề chung cho cả lớp / Xáo trộn
  cho mỗi học sinh / Chia lớp làm nhiều ca thi), rồi "Tạo đề". *Nâng cao* là biểu
  mẫu đầy đủ: Mục đích (Đề thi thật / Đề thử nghiệm), Chấm điểm (Tự động / Kết hợp),
  Giám thị (Không / Cơ bản / Nghiêm ngặt), trộn câu và trộn đáp án. Sau 3 đề, giao
  diện hiện biểu ngữ "Bạn đã tạo nhiều đề. Bật chế độ Nâng cao để xem chỉ số chất lượng câu
  hỏi chi tiết?" với nút "Bật ngay" và "Bỏ qua". Không có công tắc quay lại mức Cơ bản.
- **Câu tự luận** trong đề có ô **"Rubric (tuỳ chọn)"** (ô soạn thảo định dạng, gợi ý "Tiêu chí chấm bài…")
  và "Số từ tối thiểu (0 = không yêu cầu)". Khi chấm, rubric hiện ngay trên bài làm trong khối thu gọn
  **"Rubric chấm"** (bấm để mở), cả ở trang "Chấm bài" lẫn trang "Xem bài làm" của từng lượt thi; câu
  không có rubric thì không hiện khối này.
- Nút xuất bản vẫn ghi "Publish". **Publish chỉ làm đề sẵn sàng, không tự mở thi**; hộp thoại sau Publish
  dẫn sang "Tổ chức thi →". Đề luyện thi (đề thi thử, mục 12) cho học viên đã ghi danh làm ngay, không cần ca.
- Mỗi thẻ đề có nút "Xoá"; đề đã có lượt thi thì nút khoá kèm lý do ("Đề đã có lượt thi nên không xoá được.").
- **Phiếu khảo sát** (mới 2026-11-11, `docs/tieu-chi/de-thi-khao-sat.md`): ở biểu mẫu đề, mục "Nâng cao — mục
  đích, chấm điểm, giám thị, trộn đề…" › "Mục đích" có thêm **"Khảo sát (không chấm điểm)"** (chỉ đề viết). Đề
  Khảo sát không chấm, không hiện điểm, không trộn câu hay lựa chọn, không giám sát toàn màn hình; đổi sang hoặc
  ra khỏi Khảo sát bị chặn khi đề đã có lượt làm. Tab Nội dung đổi tiêu đề thành "Nội dung phiếu khảo sát", có
  hai nút **"Thêm phần"** và **"Câu không thuộc phần nào"** (không có AI import, Excel import, ngân hàng câu
  hỏi hay chia phần chấm điểm). Mỗi phần có "Tiêu đề phần", "Lời dẫn" (sinh viên đọc ở đầu phần) và **"Dùng ở
  lần đo"**: Cả hai lần / Chỉ lần trước / Chỉ lần sau. Dạng câu: Một lựa chọn, Nhiều lựa chọn, **Thang trượt**
  (Nhỏ nhất, Lớn nhất, Bước, nhãn hai đầu), Trả lời ngắn, Trả lời dài; không có đáp án đúng và không có ô điểm.
  Mỗi câu có ô **"Mã câu"** (vd TT01) làm tiêu đề cột khi xuất, sinh viên không thấy; mã trùng trong phiếu bị
  từ chối.
- **Trang sửa đề viết, mục "Tuỳ chọn"**: ba ô "Trộn thứ tự câu hỏi", "Trộn thứ tự đáp án (MCQ / MULTI)", "Hiện chi tiết
  kết quả cho thí sinh" lưu ngay khi bấm (hiện "Đã lưu"), chỉ áp dụng cho lượt thi bắt đầu sau đó. Các ô khác của
  trang lưu bằng nút "Lưu và tiếp tục" ở cuối.
- **"Thi thử"** (mới): đề viết có nút "Thi thử" cho giảng viên (`…/exams/<id>/thi-thu`) — bản thử, không tạo
  lượt thi, không ảnh hưởng điểm hay kết quả. Nộp xong hiện "Đã nộp bản thử" cùng "Thi thử lại" và "Quay lại
  đề thi".
- **Trọng số theo Phần** (mới): tab Nội dung › "Chia đề thành nhiều phần (nâng cao)" › thẻ "Trọng số điểm
  theo phần", nút "Lưu trọng số" / "Bỏ trọng số". Chỉ có hiệu lực khi đề từ 2 phần, mọi phần có trọng số,
  tổng đúng 100%, và không phần nào rút ngẫu nhiên từ ngân hàng. Khi có hiệu lực, trọng số thay điểm %
  chính thức (trang Kết quả, tệp Excel, kết quả học viên xem); điểm thô giữ nguyên; trang Kết quả ghi chú
  "Điểm tính theo trọng số: …".

**Tổ chức thi** (`/instructor/organize`, tiêu đề "Tổ chức thi", câu hỏi "Bạn định tổ chức kiểu gì?"). Trang
chỉ có 3 thẻ để TẠO MỚI; lịch sử không còn ở đây (mỗi trang con có dòng "Xem và quản lý các lần thi trong
Lịch sử thi →"). Đi từ đề sang (nút Tổ chức thi) thì hiện "Đang tổ chức cho đề: …" và chọn sẵn đề.
1. **Link thi nhanh** (`/instructor/organize/quick`): "Đề thi" · "Thời lượng làm bài (phút)" · "Hiện đáp án
   và kết quả" (4 lựa chọn: Hiện ngay sau khi nộp / Hiện điểm, không hiện đáp án / Hiện sau khi đóng buổi
   thi / Không hiện) · "Tuỳ chọn nâng cao — giờ mở/đóng" (Hẹn giờ mở, Hẹn giờ đóng) · nút "Mở". Mở xong
   hiện "Đã mở buổi thi.", mã 6 ký tự, nút sao chép link, mã QR, "Mở buổi khác", "Xem kết quả". Không hẹn
   giờ thì buổi mở ngay và đóng khi giảng viên bấm.
   **Phiếu khảo sát** cũng mở ở đây: danh sách đề ghi "[Khảo sát]" trước tên; chọn phiếu thì ô hiện đáp án
   biến mất, thay bằng **"Lần đo"** (Lần trước / Lần sau, thêm "Không phân lần" nếu phiếu không có phần gắn
   lần đo). Mở xong hiện "Đã mở phiếu khảo sát — lần trước." (hoặc lần sau). Sinh viên quét QR phải đăng nhập
   và đã ghi danh khoá, trừ khi tích ô **"Cho cả người chưa ghi danh khoá làm phiếu"** (mặc định tắt; phiếu đang mở
   thì bấm "Mở" lại với cùng lần đo và cùng kiểu hẹn giờ để đổi, mã QR giữ nguyên); mỗi người làm một lần cho mỗi lần đo; nộp xong chỉ thấy "Đã ghi nhận phiếu của bạn".
   "Xem kết quả" của phiếu chỉ đếm số đã nộp / đang làm và có hai nút **"Xuất câu trả lời (Excel)"** (ca này)
   và **"Xuất mọi lần đo của phiếu"**: mỗi lượt nộp một dòng, mỗi câu một cột theo mã câu, lựa chọn ghi số thứ
   tự, kèm sheet "Từ điển câu hỏi".
2. **Thử nghiệm câu hỏi**: cùng một biểu mẫu với link thi nhanh (blurb nói mặc định không hiện đáp án — chưa
   kiểm chứng trong mã).
3. **Kỳ thi chính thức** (`/instructor/organize/formal`): "Đề thi" · "Tên ca" (tuỳ chọn) · "Mở lúc" ·
   "Đóng lúc" · "Cách vào thi" (**Theo phòng** / **Tự do**) · "Hiện đáp án và kết quả" (Sau khi đóng ca /
   Ngay sau khi nộp / Không hiện) · nút **"Tạo ca thi"**. **Không còn bước tạo đợt, không còn "+ Tạo đợt
   thi" hay "Trưởng đợt"**: cấu trúc là **Ca thi › Phòng thi**. Tạo xong sang trang ca
   (`/instructor/exam-sessions/<id>?tab=rooms`).

**Trang ca** (nút "Quản lý ca" ở Lịch sử thi): 3 tab **Tổng quan · Phòng thi · Kết quả**; đầu trang có "In
phiếu mã", "Live monitor", bộ đếm "Đang chờ: N" (người trong phòng chờ).
- Thẻ "Chế độ thi": "Đổi sang Tự do" / "Đổi sang Theo phòng" (chặn khi có bài đang làm). Theo phòng: "Nguồn
  mã thi cho thí sinh" là Ngẫu nhiên (8 ký tự) hoặc MSSV. Tự do: có "Mã thi chung", "Copy mã", "Sinh mã mới"
  và đường dẫn `/thi`.
- Tab Tổng quan: "Thông tin ca thi" › "Chỉnh sửa" (Mã ca, Tên ca, Mở từ, Đóng lúc, "Thời lượng (phút) —
  override", "Số thí sinh tối đa" — ô này chỉ hiện với ca Tự do), "Đổi trạng thái", "Vùng nguy hiểm" › "Xoá ca
  thi".
- Tab Phòng thi: **"Danh sách thí sinh"** của cả ca (chỉ chế độ Theo phòng) với ba nguồn **"Lấy từ lớp
  học"**, **"Dán từ Excel"** (cột Họ tên, MSSV, Email, Mã lớp học, Mã lớp thi; chỉ Họ tên bắt buộc), **"Gõ
  từng em"** ("Thêm thí sinh"), và "Dán cột MSSV" (ghép theo email). Bảng phòng: **"Nhập từ danh sách"** (dán
  bảng phòng + giám thị + lớp học + thí sinh; bắt buộc cột "mã lớp thi" = tên phòng; tối đa 2.000 dòng) và
  **"+ Thêm phòng thi"** (hộp thoại "Tạo nhiều phòng thi", tối đa 50 phòng). Cột: Tên phòng, Địa điểm / Zoom,
  Giám thị, Người chấm, Thí sinh, Đang làm, Đã nộp. Mỗi phòng có "Mã giám thị" (gửi riêng cho giám thị) và
  "Mã phòng cho thí sinh".
- **Mở và đóng ca:** ca chính thức chạy theo giờ "Mở lúc" / "Đóng lúc". Trạng thái Nháp / Đang mở / Đã đóng /
  Lưu trữ **chỉ để phân loại** (không tự mở hay đóng ca). Muốn dừng sớm thì sửa "Đóng lúc" trong "Chỉnh sửa".
  Nút "Đóng ca" / "Mở lại" chỉ có với ca chạy thủ công (thường là link thi nhanh không hẹn giờ).

**Lịch sử thi** (`/instructor/exam-history`): tab Tất cả · Link thi nhanh · Thử nghiệm câu hỏi · Kỳ thi chính
thức. Mỗi thẻ ca có nhãn Đang mở / Đã đóng, số "bài đã nộp", và các nút "Giám sát" (ca đã đóng thành "Xem
lại") · nút kết quả · "Tải" · "Quản lý ca" (chỉ ca chính thức) · "Phòng thi" · "Đóng ca" / "Mở lại" · "Lưu trữ"
(chỉ ca đã đóng) · "Xoá". Xoá chỉ được khi ca đã đóng và chưa có bài nộp; nếu không, hộp thoại "Xoá ca thi?"
gợi ý "Lưu trữ ca". Ca đã lưu trữ biến khỏi các tab chính và nằm ở trang "Đã lưu trữ" (nút ở góc phải đầu trang
Lịch sử thi, có số lượng; nút "Về Lịch sử thi" để quay lại); ở đó thẻ có nút "Bỏ lưu trữ" để đưa ca về lại. Lưu trữ không đổi gì với bài làm hay kết quả.
**Nút kết quả đổi theo tình trạng ca:** chưa ai nộp thì không có nút kết quả và không có "Tải"; ca đang mở có
bài nộp ghi "Kết quả tạm" (số liệu còn thay đổi); ca đã đóng ghi "Kết quả" (nút xanh nổi bật); ca Thử nghiệm
câu hỏi ghi "Phân tích câu hỏi" và mở thẳng lát "Theo câu hỏi". Khi còn bài có câu tự luận chờ chấm, ô số ghi
"n chờ chấm" màu hổ phách và có thêm nút "Chấm bài · n" mở thẳng lát "Chờ chấm tay" của ca đó (ca Thử nghiệm
câu hỏi không có chấm tay).

**Kết quả:** nút kết quả mở `/instructor/exam-runs/<id>` với ba lát cắt "Theo thí sinh/học viên" · "Theo câu
hỏi" · "Chờ chấm tay"; có lọc ca và phòng, tìm kiếm, sắp xếp (kể cả "Chờ chấm trước" khi đề có tự luận). Bảng
theo thí sinh có các cột "Nộp lúc" · "Trắc nghiệm" (số câu đúng, ví dụ 19/20; chỉ hiện khi đề có câu máy chấm) ·
"Tự luận" (chỉ hiện khi đề có câu tự luận hoặc trả lời ngắn) · "Tổng điểm" · "Trạng thái". Ở cột "Tự luận", bài còn
câu chờ chấm có nút "Chấm bài · n câu" mở bài làm ngay tại câu đầu tiên chờ chấm (có rubric và nút
"Gợi ý chấm" của AI); bài đã chấm hiện điểm tự luận và link "Xem bài". "Tổng điểm" của bài còn câu chờ chấm
để trống ("—") cho đến khi chấm xong; điểm trung bình đầu trang chỉ tính bài đã chấm xong. Bấm "Xem bài làm" mở bài (chỉ bài đã nộp; chấm tại chỗ câu tự luận, "← Bài trước" / "Bài sau →", nhãn "Đã chấm xong"). Menu
"Xuất file": "Bảng điểm (Excel)" và "Dữ liệu phân tích (CSV)". Tab Kết quả của trang ca có "Xuất bảng điểm ca
thi (Excel)", mỗi dòng một thí sinh (STT, Họ tên, MSSV, Email, Mã lớp học, Mã lớp thi, Phòng, Mã thi, Trạng
thái, Điểm, Điểm thang 10, Nộp lúc, Số lượt); thí sinh chưa vào thi vẫn có dòng.

**Thí sinh thấy gì:** vào `/thi` ("Bắt đầu làm bài thi", ô "Mã thi", "Vào thi →").
- **Mã chung 6 ký tự** (link thi nhanh, ca Tự do): bắt buộc đăng nhập, không cần ghi danh khoá; được thêm vào
  ca và xếp vào phòng mặc định.
- **Mã cá nhân 8 ký tự** (ca Theo phòng): không cần đăng nhập; lời chào theo tên, màn "Xác nhận lớp học" rồi
  "Xác nhận → Bắt đầu thi". Mã vào thi là duy nhất toàn hệ thống.
- **Phòng chờ** mở trước giờ thi 15 phút ("Đã vào phòng chờ", đếm ngược), tới giờ tự sang "Ca thi đã mở" kèm
  nút "Vào thi"; đồng hồ làm bài chỉ chạy từ lúc bấm "Vào thi". Ca thủ công chưa mở ghi "Đang chờ giảng viên
  bắt đầu".
- **Giới hạn mạng khi vào thi** là cài đặt của quản trị trường (`/org-admin/settings`), giảng viên không tự
  đặt; thí sinh ngoài dải mạng thấy "Bạn đang ở dải mạng không phù hợp để vào thi." Đề luyện thi không bị giới
  hạn. Ca đủ người: "Ca thi đã đủ số lượng thí sinh tối đa. Liên hệ giảng viên."
- **Giám thị** vào `/giam-thi` ("Giám thị coi thi", ô "Mã giám thị", "Vào phòng thi"), không cần tài khoản,
  bằng mã giám thị của phòng (khác mã thí sinh). Xem kết quả: `/exam/<mã>/result`, theo lựa chọn "Hiện đáp án
  và kết quả" của ca.

"Chốt" = cố định bộ câu đang rút ngẫu nhiên từ ngân hàng vào đề. Trình hướng dẫn Cơ bản còn dùng chữ "học
sinh" ("Phát đề cho học sinh") — lệch thuật ngữ "học viên"/"thí sinh" của khoá. Tab Kết quả của trang ca còn
hiện "Đạt / Chưa đạt" và "Điểm %" cũ — đừng lặp lại.

## 6. Bài tập

- Thêm bằng thẻ "Assignment" ("Bài tập — instructor chấm tay") hoặc "+ Thêm
  assignment". Ô: "Tiêu đề assignment", "Mô tả nhiệm vụ...", "Hạn nộp (optional)",
  "Điểm tối đa". Mục **"Cách nộp"**: "Nộp cá nhân" / "Nộp theo nhóm" (link "Xem các nhóm"; đã có bài nộp
  thì không đổi được). Có mục thu gọn "Gợi ý dạng bài làm (không bắt buộc)" với nút
  **"Gợi ý bằng AI"** và các dạng: Tóm tắt, Tự giải thích, Hình dung tình huống,
  Vẽ sơ đồ, Vẽ minh hoạ, Dạy lại, Thực hành minh hoạ. Form tạo/sửa bài tập **không còn** ô rubric.
- **Thẻ bài tập trong bài học** có nút "Xem bài nộp" và ba nút biểu tượng không chữ (rê chuột mới hiện tên):
  con mắt (ẩn/hiện với học viên), bút chì "Sửa assignment" (mở lại form: tiêu đề, mô tả, điểm tối đa, cách nộp,
  hạn nộp), thùng rác "Xóa assignment" (hỏi "Xóa assignment này?"; **xoá luôn mọi bài nộp và điểm** của bài tập,
  không khôi phục được, kể cả khi đã có học viên nộp). **Chưa có chuyển bài tập sang bài học khác**: đặt nhầm
  chỗ thì tạo bài tập mới ở bài đúng rồi xoá bài cũ, tốt nhất trước khi học viên nộp. Bài tập chỉ quản lý (sửa,
  xoá) ở trang bài học; trang `/instructor/assignments` chỉ để xem bài nộp và chấm.
- **Tiêu chí chấm (rubric)** của bài tập: khung **"Rubric chấm điểm (không bắt buộc)"** nằm TRÊN bảng "Danh
  sách" ở trang bài nộp, gợi ý "Ví dụ: 3đ nêu đúng khái niệm. 4đ có ví dụ. 3đ trình bày rõ ràng.", nút
  "Lưu rubric", tối đa 5.000 ký tự. **Chỉ nhập bằng chữ, không đính kèm tệp**: rubric có sẵn trong Word/PDF
  thì sao chép phần chữ rồi dán vào khung. Trong cửa sổ chấm có khối thu gọn "Rubric chấm điểm (bấm để xem / sửa)"
  (tự mở khi chưa có rubric). **Không phải bảng tiêu chí có cấu trúc**; AI đọc đúng đoạn chữ này khi gợi ý
  điểm. Các chỗ nhập rubric khác của Limio: câu tự luận trong đề thi ("Rubric (tuỳ chọn)", mục 5), vấn đáp AI
  (mục 13), nhiệm vụ Đấu trường kiểu chấm chéo (mục 16, đây mới là bảng có cấu trúc).
- **Màn chấm** `/instructor/assignments`: hai tab "Danh sách assignment" và "Cần chấm"
  (hàng chờ của mọi khoá; đếm theo từng người, chưa gộp theo nhóm). Trang bài nộp có bốn thẻ số **"Tổng học
  viên · Chưa nộp · Chờ chấm · Đã chấm"**, bảng "Danh sách" (STT / Người nộp / Lớp / Trạng thái "Chưa nộp /
  Đã nộp / Đã chấm" / Ngày giờ nộp / Bài làm / Điểm), ô tìm theo tên hoặc email, lọc "Tất cả lớp (n)", sắp
  xếp theo cột.
- **Cửa sổ chấm** ("Xem bài làm"): chia hai cột từ màn hình lớn — trái là **xem trước file đính kèm** (PDF nộp
  qua upload, ảnh, video, audio, YouTube/Vimeo, Google Docs/Sheets/Slides/Drive; loại khác hiện thẻ link và nút
  "Mở trong tab mới"), phải là bài làm và form chấm.
  - Đầu cửa sổ có **"← Trước", "Sau →"** và chỉ số "n/tổng"; phím ←/→ cũng chuyển bài (trừ khi con trỏ ở ô
    nhập). Chân cửa sổ có ô tích "Chỉ chuyển qua bài chờ chấm" và "← Quay lại danh sách". Chuyển bài khi điểm
    hoặc nhận xét chưa lưu thì hỏi xác nhận.
  - Ô "Điểm", "Nhận xét"; nút "✓ Chấm điểm" / "Cập nhật điểm"; **"Chấm & bài tiếp →"** lưu rồi chuyển bài kế
    (với bài đã chấm đổi thành "Cập nhật & bài tiếp →"). Nhận xét này đến tay học viên.
  - **"✨ Gợi ý điểm bằng AI"** điền sẵn điểm và nhận xét *nháp* — AI không bao giờ tự lưu. AI chấm từng tiêu
    chí rồi hiện "Theo tiêu chí: tên x/y" (điểm làm tròn số nguyên; nhận xét là chữ thường, không markdown).
    AI đọc chữ trong PDF/Word/txt, Google Docs/Sheets/Slides đã mở quyền xem, và bài nói (chưa có bản chữ thì
    chuyển chữ ngay, trừ vào ví AI của giảng viên). **AI không chấm ảnh, video, PDF scan hay link ngoài** (hiện
    cảnh báo "AI chưa đọc …"). **Giới hạn 20.000 ký tự (khoảng 7 trang)**; bài dài hơn có cảnh báo "Bài dài
    khoảng N trang — AI sẽ chấm tối đa được 20.000 ký tự…".
- **Nộp theo nhóm:** nhóm do **học viên tự lập** ở khối "Nhóm của tôi" trên trang khoá (chỉ hiện khi khoá có
  bài tập nhóm): "Tạo nhóm" / "Vào nhóm bằng mã" (mã 6 ký tự), "Sao chép mã", "Đổi mã", "Đổi tên" (trưởng nhóm
  khi chưa khoá), "Rời nhóm". Giảng viên vào trang **"Nhóm làm bài tập"** (`/instructor/courses/{id}/teams`,
  mở từ tab "Lớp học") để đặt "Số người tối đa mỗi nhóm", "Khoá danh sách nhóm" / "Mở khoá", đổi tên nhóm
  (bút chì), đặt trưởng nhóm, gỡ người, chuyển người sang nhóm khác, thêm người chưa có nhóm — kể cả khi đã
  khoá. Trang chấm bài nhóm: mỗi nhóm một dòng, cột "Điểm nhóm", mục "Sinh viên chưa có nhóm"; cửa sổ chấm có
  "Phần việc của tôi" của từng người, "Điểm nhóm", "Chỉnh điểm riêng" / "Bỏ điểm riêng" (chấm điểm nhóm xong
  mới chỉnh riêng được). Học viên thấy "Nộp lần cuối bởi …"; nộp lại đưa cả nhóm về chưa chấm, có hộp xác
  nhận.
- **Tự luận trong đề thi** chấm ở trang "Chấm bài" của đề thi (cột điểm tự luận) với nút **"Gợi ý chấm"**;
  "↻ Chấm lại tất cả" nằm cùng trang và chỉ tính lại câu trắc nghiệm (giữ điểm tự luận đã chấm tay).
  Người SỬA được đề còn có: khối **"Rubric chấm tự luận"** (đầu trang; "Nhập / sửa rubric" → ô văn bản tự do cho từng
  "Câu tự luận n", tối đa 5.000 ký tự, "Lưu rubric"; sửa được cả khi đã có bài nộp, không đổi điểm đã chấm; đề lưu
  trữ thì không sửa) và khung **"✨ Gợi ý điểm tự luận bằng AI cho cả đề"** với nút **"Gợi ý điểm bằng AI cho n bài tự
  luận chưa chấm"** (hộp xác nhận: ô "Chạy cho" chọn một câu hoặc "Tất cả câu tự luận", số bài, ước lượng token, số dư
  ví, cảnh báo câu chưa có rubric, ô tích "Chạy lại cả bài đã có đề xuất (tốn thêm token)", "Bắt đầu (n bài)", "Huỷ");
  chạy nền, có thanh tiến độ và "Dừng". Đề xuất được lưu: thẻ bài hiện "AI đề xuất x/y điểm" và điền sẵn điểm/phản hồi
  (chưa phải điểm). Sửa rubric xong, đề xuất cũ hiện "chấm theo rubric cũ" và khung có nút **"Chấm lại n bài (sau khi
  sửa rubric)"**; mọi bài đã có đề xuất thì khung vẫn hiện (nút "Chấm lại n bài đã có đề xuất"). Chốt nhanh: "Chọn tất cả
  n bài" (hoặc tích "Chọn để chốt theo đề xuất AI" ở từng thẻ) rồi **"Chốt theo đề xuất AI cho n bài"** (có hỏi xác nhận; ghi
  điểm thật và nhận xét của AI làm phản hồi học viên sẽ thấy; bỏ qua bài đã chốt, chưa có đề xuất hoặc đề xuất theo rubric
  cũ). Bộ lọc phía trên danh sách chờ chấm: "Tất cả câu" / "Câu tự luận n" / "Chỉ bài có đề xuất AI". Bài bỏ trống không
  gọi AI; bài đã chốt không bị chạy lại. Trang
  "Chấm tự luận" (`/instructor/grade-essays`) là hàng chờ chấm tự luận của quiz và đề thi, **không có** "Gợi ý
  chấm". Trong chấm bài thi, "Gợi ý chấm" không hứa đọc tệp.

## 7. Hạn theo lớp (đổi 2026-09-30)

Nằm trong **form sửa** bài tập hoặc bài kiểm tra. Tiêu đề **"Hạn nộp bài"** (bài tập) hoặc **"Khi nào học
viên được làm bài?"** (quiz). Hai lựa chọn: **"Cùng một lịch cho mọi lớp"** và **"Mỗi lớp một hạn riêng"**
(quiz: "Mỗi lớp một lịch riêng"). Ô ngày: "Mở lúc" và "Hạn nộp" / "Đóng lúc"; để trống thì hiện "Mở ngay" /
"Không có hạn" / "Không đóng". Có "Chọn tất cả lớp" và **"Áp dụng cho n lớp đã chọn"**; hàng chung là "Tất cả
học viên" hoặc "Chưa vào lớp nào". Hạn chỉ lưu khi bấm "Lưu" của form. (Không còn nút "Dùng hạn chung" /
"Sửa".)

## 8. Cá nhân hoá và lộ trình

- Khi bật "Bật cá nhân hoá học tập", **mỗi bài học tự thành một "Chủ đề"** — giảng
  viên không phải gắn tay. Câu hỏi trong bài thừa hưởng chủ đề của bài.
- Giảng viên tự gắn: chip "n chủ đề" / "chưa có chủ đề" ở thanh trên của bài mở ra
  hộp chọn có ô tìm và "+ Tạo skill mới...". Chủ đề giảng viên gắn **luôn thắng**
  chủ đề tự sinh. Bài kiểm tra độc lập (không gắn bài học) không được gắn tự động.
- **Quan niệm sai** (còn gọi lỗi tư duy): trong biểu mẫu câu hỏi có ô "Không gắn quan
  niệm sai" và "+ Tạo quan niệm sai mới". Gắn vào *phương án sai* để hệ thống nói
  đúng học viên hiểu nhầm chỗ nào.
- **Nắm kiến thức** (`/instructor/learner-insights`): **nhãn thật trong giao diện còn tiếng Anh** — tiêu đề
  "Learner Insights"; thẻ số "Học viên tracked", "Skill tracked", "Mastery TB", "HV có skill
  yếu"; "Ma trận học viên × skill"; "Coverage theo skill". Có hộp chọn **"Tất cả khoá"** để lọc theo khoá
  (mới). Khi hướng dẫn, nói "chủ đề" và nêu kèm nhãn thật để giảng viên tìm. Giảng viên thấy phần trăm.
- **Học viên cần hỗ trợ** (`/instructor/courses/{id}/struggling-students`): cột
  "Lỗi tư duy chưa khắc phục", "Kỹ năng yếu", "Hoạt động gần nhất". Lối vào từ trang
  Học viên.
- **Học viên chỉ thấy nhãn, không thấy phần trăm:** **Cần ôn** (dưới 60%) ·
  **Nên luyện thêm** (từ 60% tới dưới 85%) · **Vững** (từ 85%) · "Chưa có dữ liệu".
  Trang `/me/skills` "Bản đồ chủ đề của bạn"; trang khoá có "Lộ trình của bạn" với
  các bước "Ôn lại trước khi học tiếp", "Bài tiếp theo", "Luyện thêm cho chắc", "Có
  thể lướt qua"; ở bài có thể thấy "Bạn có thể bỏ qua bài này".

## 9. Lớp học và tương tác

- **Lớp học** (tab "Lớp học", `/enroll/[mã]` cho học viên): nút "Tạo lớp" mở biểu mẫu **"Tạo lớp học"** có
  "Tên lớp" (gợi ý "Vd: Lớp K65-CS1"), **"Kỳ học"** (ví dụ "HK1 2026-27") và **"Ghi chú"**; có thêm
  **"Nhập từ Excel"** để tạo nhiều lớp (Tên lớp / Kỳ học / Ghi chú, tối đa 200 lớp). Danh sách lớp là bảng
  "Tên lớp / Kỳ học / Ghi chú / Sĩ số / Ngày tạo" với ô "Tìm lớp học"; bấm một dòng để mở rộng, có các nút
  "Sửa", "Tạo lại mã mời" (link cũ chết ngay), "Xoá" (chỉ khi lớp rỗng), **"Danh sách học viên (n)"** và, khi đã bật tính năng
  trung tâm (xem dưới), nút chính **"Lịch dạy"** kèm một dòng tóm tắt lịch của lớp ("Chưa có lịch, đặt lịch ngay" hoặc
  "24 buổi, thứ ba và thứ năm 18:30, buổi tới 27/10"). Mỗi
  lớp có hộp **"Link mời vào lớp"** kèm "Sao chép" và "Mã QR". **"Nhập học viên"** nhận tệp CSV có dòng đầu
  `name,email`. Danh sách lớp có cột Học viên / Trạng thái / Vào lớp / Tiến độ / Điểm quiz gần nhất /
  "Chuyển lớp". Khoá "Chỉ vào bằng link mời lớp" chỉ vào được bằng các link này. Trang đón: "Lời mời tham gia
  lớp học" → "Vào học". Từ tab này còn mở được trang "Nhóm làm bài tập" (mục 6).
- **Điểm danh QR** (mới, CENTER C2-QR): giảng viên chiếu một mã QR đổi 20 giây một lần, sinh viên quét, làm một quiz ngắn rồi được ghi
  có mặt. Dùng được cho mọi khoá, kể cả khoá không thuộc trung tâm và khoá chưa chia lớp. Lối vào: tab "Lớp học", bấm vào dòng lớp để mở rộng
  là thấy nút **"Điểm danh QR"** (khoá thường: cạnh **"Danh sách học viên"**; khoá trung tâm: trong khối lịch dạy, cạnh **"Lịch dạy"**);
  cùng nút đó nằm cạnh tên lớp ở trang lớp, ở trang điểm danh của một buổi (buổi đã có phiên thì thêm **"Xem phiên QR"**); ở tab "Lớp học", thông báo
  **"n học viên chưa được xếp lớp"** (khoá chưa chia lớp thì ghi **"Khoá chưa chia lớp · n học viên"**) có nút **"Điểm danh QR"** và, khi đã
  có dữ liệu, **"Xem điểm danh"** mở trang **"Điểm danh · Cả khoá"** / **"Điểm danh · Chưa xếp lớp"** (chỉ người quản khoá).
- **Mở phiên QR**: trang "Điểm danh QR" có khối **"Buổi học"** (lớp đang trong giờ một buổi, kể cả sớm 30 phút, thì dùng buổi đó; ngoài ra tự tạo
  một buổi bắt đầu lúc này, không cần đặt lịch (dài mặc định 150 phút, không có ô sửa), buổi này tên **"Buổi điểm danh"** và không tính vào số buổi của lịch;
  lớp đã đặt lịch thì có dòng cảnh báo giờ này không trùng buổi nào, kèm **"Mở lịch dạy của lớp"** để thêm buổi dạy bù nếu muốn ghi vào đó;
  đi từ trang của một buổi không diễn ra lúc này thì có dòng báo kết quả không ghi vào buổi đó). Khối **"Câu hỏi"** (1 đến 20 câu): ô **"Nguồn câu hỏi"** gồm quiz trong bài học
  (ghi theo "tên bài · tên quiz (số câu)") và ngân hàng câu hỏi; chỉ các câu chấm tự động được (quiz bỏ qua tự luận, trả lời ngắn, câu nghe, sắp
  xếp nhiều thứ tự đúng, và ghi "Bỏ qua n câu không dùng được"). Có ô "Tìm trong nội dung câu", nút **"Chọn tất cả"** (dừng ở 20 câu; đã tick
  hết thì thành **"Bỏ chọn"**). Chọn quiz chưa ẩn thì có khung lưu ý (nền vàng) nói sinh viên làm trước được; quiz đã ẩn (nút **"Ẩn quiz"** ở đầu quiz) thì học
  viên không mở được lượt mới kể cả có link. Đề thi không phải nguồn câu của điểm danh. Nút **"+ Gõ câu hỏi nhanh"** nằm ngay cạnh ô nguồn (ẩn khi đã đủ 20 câu; câu gõ ra nằm dưới danh sách câu của quiz): ("Một đáp án đúng" / "Nhiều đáp án đúng",
  "+ Thêm đáp án", "Bỏ câu"; câu gõ nhanh không vào ngân hàng). Khối **"Cài đặt"** gấp sẵn (dòng tóm tắt giá trị đang dùng, vd "1 câu mỗi người · làm bài 0,5 phút · nhận người vào 5 phút"; không ô nào bắt buộc, bấm vào để đổi): **"Mỗi sinh viên làm (số câu)"** (mặc định tất cả, ít hơn
  thì rút ngẫu nhiên), **"Thời gian làm bài (phút)"** (từ 0,25 đến 15 phút, số lẻ được; để trống: nếu mọi câu từ một quiz có đặt giờ thì lấy giờ quiz chia theo số câu mỗi người làm, còn lại 30 giây mỗi câu), **"Thời gian nhận người vào (phút)"**
  (mặc định 5, từ 1 đến 30), **"Số câu đúng tối thiểu"** (mặc định 0: nộp kịp giờ là có mặt), **"Quét lại mã khi nộp"** (mặc định tắt).
  Dưới mỗi ô số có ghi khoảng cho phép; nhập ngoài khoảng thì Cài đặt tự mở ra, ô đó viền đỏ, con trỏ về ô đó và thông báo ghi đúng tên ô.
  Đáy trang có thanh cố định: nút **"Mở điểm danh"** kèm một dòng nói còn thiếu gì ("Chọn hoặc gõ ít nhất 1 câu hỏi.", "Chọn buổi học ở trên.") hoặc "Sẵn sàng: n câu, làm bài x phút.".
- **Theo dõi phiên QR**: màn theo dõi có nút **"Màn chiếu"** (mở tab mới để chiếu: mã QR, số giây còn lại, "Đã có mặt x/y", "Đang làm", "Nên
  kiểm tra" chỉ là con số, không hiện tên), **"+2 phút"**, **"Kết thúc"** (hỏi lại, nút **"Kết thúc phiên"**). Bốn nhóm **"Đã có mặt"**,
  **"Đang làm"**, **"Chưa đạt / chưa nộp"**, **"Chưa quét"**, số câu đúng từng người, nhãn **"Nên kiểm tra"** ("Thử dùng chung máy",
  "Máy của người khác", "Máy lạ"; chỉ gợi ý, không tự phạt). Dòng giảng viên đã đánh dấu trước không bị ghi đè, màn theo dõi ghi
  "đã quét QR, đang ghi là Vắng". Phiên kết thúc thì có **"Mở phiên mới"** (cho người đến muộn) và **"Ghi vắng cho n người chưa điểm danh"**
  (hiện danh sách tên, bấm **"Ghi vắng"** mới ghi, không đè dòng đã có; người đó làm đạt ở phiên sau thì đổi thành có mặt hoặc muộn).
  **"Trang điểm danh của buổi"** để sửa tay.
- **Sinh viên điểm danh QR**: quét mã bằng camera điện thoại, đăng nhập nếu chưa (mã vào giữ được 3 phút), bấm **"Bắt đầu"**, làm câu hỏi, bấm
  **"Nộp"** (phiên bật quét lại thì **"Quét mã để nộp"** rồi mới nộp). Kết quả "Đã ghi có mặt", "Đã ghi có mặt (muộn)" hoặc "Chưa đạt: đúng x/y
  câu, báo giảng viên"; không hiện đáp án. Muộn khi bắt đầu làm sau hơn 15 phút kể từ giờ bắt đầu buổi (hoặc từ lúc mở phiên đầu tiên nếu mở trễ
  hơn). Một trình duyệt chỉ điểm danh cho một người trong cả buổi.
- **Giới hạn của điểm danh QR**: không dùng định vị GPS, không có mã số gõ tay (máy hỏng camera thì giảng viên đánh dấu tay). Bạn trong lớp
  gửi link, ảnh mã hoặc gọi video cho người vắng: người đó mở trong khoảng 25 giây là vẫn điểm danh được, và dùng điện thoại quen của mình thì
  không bị gắn nhãn nào (bật "Quét lại mã khi nộp" làm khó hơn); bạn biết mật khẩu người vắng và mở cửa sổ ẩn danh cũng vẫn lọt; đối chiếu số người có mặt với số người đếm được trong phòng là chốt chặn cuối. Quiz điểm danh không vào bảng điểm.
- **Chuyên cần ở lớp ngoài trung tâm**: lớp đã có dữ liệu điểm danh thì trang lớp hiện bảng **"Chuyên cần"** và danh sách **"Buổi đã điểm danh"**
  (mỗi buổi có "Điểm danh", "Xem phiên QR"); không hiện đặt lịch, giáo trình, mục tiêu, "Bắt đầu buổi" hay "Kết thúc buổi". Buổi tự tạo cũng
  không có hai khối này, kể cả ở khoá trung tâm.
- **Kết quả luyện nghe** (mới, A2 Listening Practice; chỉ khoá có bài nghe ba giai đoạn Pre, While, Post): trong khoá, tab "Lớp học", nút
  **"Kết quả luyện nghe"**. Mỗi sinh viên một dòng với **"Bài đã xong"**, **"Đúng lần đầu"**, **"Hay sai ở"**, **"Làm gần nhất"** và mỗi bài một
  cột (số ô form đúng ở lần kiểm tra đầu tiên; "Đã xong" hoặc "Đang làm n/n"). Được xem nhiều lớp thì có hàng nút chọn lớp. Bấm tên sinh viên
  mở trang riêng: biểu đồ **"Tiến bộ qua từng bài"** (phần trăm ô form đúng ở lần kiểm tra đầu tiên), đúng sai theo loại thông tin và **"Từng bài"** (hai phiếu, lời nhắc, gợi ý, từng câu trả lời kèm đáp án). Bản ghi âm shadowing
  không nghe được ở đây, chỉ biết đã ghi âm hay chưa. Quyền xem theo lớp như "Tổng hợp điểm danh".
- **Kiểm tra đầu vào** (mới; chỉ khoá có bài nghe ba giai đoạn, người sửa được khoá): trong khoá, tab "Tổng quan", nút
  **"Thiết lập kiểm tra đầu vào"**. Trang có ba khối: **"Đề kiểm tra"** (chỉ liệt kê đề thi thử đã xuất bản của khoá), **"Mức điểm"** (điểm tối
  thiểu của A2 → B1, B1 → B2, B2 → C1; A1 → A2 luôn từ 0; để trống nếu đề không kiểm tra tới), **"Chương học theo trình độ"**; rồi **"Lưu"** hoặc
  **"Gỡ khỏi khoá"**. Sinh viên thấy thẻ mời ở đầu trang khoá, làm một lần, nhận trình độ và bài nên bắt đầu; bài hợp trình độ có nhãn "Phù hợp
  với bạn"; mọi bài vẫn mở được. Đề đã chọn không hiện ở khối "Thi thử" và không luyện đề được. Kết quả nằm ở cột **"Đầu vào"** của trang "Kết
  quả luyện nghe"; trang riêng của từng sinh viên có nút **"Cho làm lại"** (mở đúng một lượt). Đổi mức điểm thì trình độ của người đã làm đổi theo.
- **Tổng hợp điểm danh cả khoá** (mới, CENTER C2): trong khoá, tab "Lớp học", nút **"Tổng hợp điểm danh"**; hoặc ở bảng "Chuyên cần" của
  trang lớp, liên kết **"Xem theo từng buổi"**. Trang **"Tổng hợp điểm danh"** có bốn số **"Sinh viên"**, **"Buổi"**, **"Chuyên cần"**,
  **"Cần chú ý"**, ô **"Tìm theo tên, email..."** và, khi được xem nhiều lớp, ô chọn lớp có thêm **"Tất cả lớp"**. Chọn một lớp: mỗi sinh viên
  một dòng, mỗi buổi một cột (buổi không gắn quiz: ô ghi **"Có mặt"**, **"Muộn"**, **"Vắng"** hoặc **"Có phép"**; – là **"Chưa điểm danh"**),
  rồi các cột đếm **"Có mặt"**, **"Muộn"**, **"Vắng"**, **"Có phép"** và **"Chuyên cần"**. Buổi điểm danh bằng quiz: ô của người đã làm bài hiện **số câu đúng / số câu** (ví dụ 2/3) thay ký hiệu, màu
  nền là trạng thái (viền trơn là chưa điểm danh); mở quiz hai lần thì lấy lượt đạt; đang làm dở chưa hiện; buổi không được xếp dạy không
  hiện điểm. **Sửa tay một người:** bấm vào ô, hộp mang tên sinh viên hiện bốn nút **"Có mặt"**, **"Muộn"**, **"Vắng"**,
  **"Có phép"** và **"Đóng"**; bấm một trạng thái là lưu ngay (không đưa ô về "chưa điểm danh" được; ghi chú đã có giữ nguyên). Buổi đã quá
  7 ngày sau giờ học, buổi chưa đến giờ điểm danh, và với giảng viên chỉ dạy là buổi không được xếp, thì ô chỉ xem (rê chuột thấy lý do).
  Bấm ngày ở đầu cột mở trang điểm danh của buổi (cột không được xếp dạy thì ngày không bấm được). "Tất cả lớp" có cột "Lớp" và số đếm, không có cột
  buổi. Cột gồm buổi không huỷ đã bắt đầu hoặc đã được điểm danh, kể cả "Buổi điểm danh" tự tạo bởi điểm danh QR. Bấm "Sinh viên", "Vắng",
  "Chuyên cần" để sắp xếp. Người quản khoá thấy mọi lớp, giảng viên chỉ dạy thấy lớp được xếp. **"Xuất Excel"** (cạnh thanh lọc, khi bảng có
  sinh viên) tải tệp .xlsx của lớp đang chọn, đủ mọi sinh viên dù đang gõ ô tìm: STT, Sinh viên, MSSV, Email, mỗi buổi một cột, các cột đếm và
  Chuyên cần; ô buổi ghi bằng chữ, buổi quiz ghi kèm điểm, ví dụ "Có mặt (2/3)". Chọn "Tất cả lớp" thì mỗi lớp một trang tính, có đủ cột buổi.
- **Bật tính năng trung tâm** (mới, CENTER mục G): các mục **"Lịch dạy"** và **"Giáo trình"** trong menu LMS (và khối
  "Lịch dạy", bảng "Chuyên cần" (trừ lớp đã có dữ liệu điểm danh, xem "Điểm danh QR" ở trên), thông báo giáo trình có bản mới ở trang lớp) **chỉ hiện khi tính năng trung tâm được bật** cho
  tài khoản: giảng viên thuộc một tổ chức có **loại "Trung tâm"** (do Platform Admin đặt ở trang quản trị tổ chức; quản trị của
  tổ chức không tự đổi được), hoặc đang dạy một khoá của trung tâm, hoặc đang dạy khoá có lớp đã đặt lịch (không bị mất lối
  vào). Giảng viên của trường thường và của nhà xuất bản không có các mục này. Học viên thấy mục **"Lịch học"** khi đang học ở lớp có buổi. Tắt chỉ ẩn,
  không xoá dữ liệu.
- **Giảng viên trung tâm** (mới, CENTER mục H): vai trò **chỉ dạy, không soạn**, do Platform Admin hoặc quản trị trường cấp cho
  thành viên của tổ chức loại trung tâm (trang quản lý thành viên của quản trị tổ chức, công tắc **"Giảng viên trung tâm (chỉ dạy)"** ở cột vai
  trò). Giảng viên trung tâm làm việc ở không gian "Giảng viên" nhưng menu chỉ còn **"Lịch dạy"**, **"Điều phối lịch"**, **"Giáo trình"**
  (và "Giám sát phòng thi" nếu được xếp coi thi); điểm danh và nhận xét sau buổi làm từ "Lịch dạy". Không có "Khoá học của tôi",
  "Assignment", "Forum Q&A", Limio-Live, Vấn đáp AI, Kiểm tra đánh giá, Đấu trường, Phân tích; không tạo được khoá. "Điều phối
  lịch" của họ chỉ hiện các buổi và lớp được xếp cho mình, chỉ xem; "Giáo trình" chỉ xem bảng phân phối chương trình. Trang chủ của họ là **"Hôm nay tôi dạy"**: các buổi được xếp cho họ hôm nay và
  7 ngày tới, mỗi buổi có tên giáo án, liên kết "Bài của buổi" và nút **"Điểm danh"**, cùng "Lịch dạy của tôi" dạng lịch. Họ chỉ
  thấy lớp và buổi được xếp cho mình (giáo viên dự kiến của buổi, hoặc giáo viên phụ trách lớp). Ở trang lớp họ chỉ xem: không có
  form đặt lịch, "Sửa", "Huỷ buổi", "+ Thêm buổi dạy bù"; vẫn có "Điểm danh" ở buổi của mình. Đặt lịch, huỷ buổi, dạy bù, cập nhật
  giáo trình chỉ chủ khoá, đồng giảng viên và Platform Admin làm được. Chủ trung tâm thêm giảng viên trung tâm vào khoá bằng vai
  trò khoá "non-editing-teacher" rồi xếp họ vào khung giờ hoặc buổi. Chưa có: đề nghị nghỉ/đổi buổi, ghi chú riêng vào giáo án.
- **Lịch dạy của lớp** (mới, CENTER C1): trang "Lịch dạy" trong menu LMS (`/instructor/lich-day`) là **lịch** giống widget "Lịch" ở
  trang chủ: nút **"Tuần"** / **"Tháng"**, **"Trước"** / **"Sau"**, bấm một ngày để xem các buổi trong ngày (kèm giáo án), bấm một
  buổi mở trang điểm danh của buổi đó (buổi đã huỷ thì mở trang lớp). Đặt lịch ở tab **"Lịch dạy"** của trang lớp (bấm nút **"Lịch dạy"** ở thẻ lớp; trang lớp có hai tab **"Lịch dạy"** và **"Học viên"**, chỉ hiện khi đã bật tính năng trung tâm, còn không thì trang lớp chỉ là danh sách học viên như cũ): "Ngày bắt đầu",
  "Tổng số buổi", các khung giờ lặp hằng tuần (thứ, giờ bắt đầu, thời lượng phút, phòng, giáo viên dự kiến),
  "+ Thêm khung giờ", "Bỏ khung này", rồi **"Áp dụng lịch"**. Áp lại chỉ sinh lại buổi chưa diễn ra. Mỗi buổi
  có "Sửa" và **"Huỷ buổi"** (hỏi lý do; huỷ thì các buổi sau tự lùi số thứ tự); **"+ Thêm buổi dạy bù"** có thể
  gắn với một buổi đã huỷ. Trùng giáo viên hoặc phòng giữa các lớp chỉ hiện cảnh báo, vẫn lưu. Buổi học cũng hiện (chấm xanh, nhãn "Buổi học") trong widget **"Lịch"** ở trang chủ của giảng viên, bấm vào mở trang điểm danh; buổi huỷ hiện
  "Đã huỷ". Học viên xem ở widget "Lịch" và thẻ **"Chuyên cần của bạn"** trên trang tổng quan, hoặc ở mục **"Lịch học"** trong menu của mình (`/me/lich-hoc`).
- **Giáo trình dựng sẵn** (mới, CENTER C3): khối **"Giáo trình dựng sẵn"** ở cuối trang **"Giáo trình"** (`/instructor/giao-trinh`, chỉ hiện
  khi thư viện có giáo trình) liệt kê các giáo trình quản trị đã phát hành (tên, ngôn ngữ, "đầu ra", số buổi, số bài). **"Xem trước"** mở
  `/instructor/giao-trinh/[packId]`: mô tả và danh sách buổi, bấm một buổi để xổ các bài kèm loại nội dung (từ vựng,
  hội thoại, audio, quiz, bài tập về nhà, ghi chú cho giáo viên). **"Dùng giáo trình này"** sao cả giáo trình về
  thành một khoá nháp của giảng viên rồi mở trang khoá đó; khoá còn nháp nên giảng viên bấm **"Publish"** thì mới có tab "Lớp học" để tạo lớp. Sửa bản sao không đụng bản gốc. Mỗi chương
  của giáo trình là giáo án của một buổi: buổi học số N của lớp (số thứ tự theo thời gian, không tính buổi huỷ) tự hiện
  dòng **"Giáo án:"** kèm các bài để mở ở khối "Lịch dạy" của trang lớp, và khối **"Bài của buổi"** (mỗi bài là một liên kết mở thẳng bài đó) khi bấm một ngày ở lịch trên trang "Lịch dạy" và "Lịch học" (cả học viên lẫn giảng viên; buổi đã huỷ thì không hiện); buổi vượt quá giáo án hiện "Chưa có giáo án cho buổi này", và trang lớp có thông báo khi giáo án nhiều
  hoặc ít buổi hơn lịch. Học viên chỉ thấy tên bài, không thấy bài ẩn, không thấy ghi chú giảng viên. Khi quản trị phát
  hành bản mới, trang lớp hiện thông báo "có bản mới" kèm nút **"Cập nhật các buổi chưa dạy"** (hỏi xác nhận; buổi đã dạy
  hoặc đã có học viên xem/làm bài được giữ nguyên và báo lại). Quản trị phát hành qua API
  `/api/admin/packs` (chưa có giao diện). Chưa có: trung tâm tự đóng gói giáo án của mình thành giáo trình.
- **Điểm danh học viên** (mới, CENTER C2): mỗi buổi chưa huỷ trong khối "Lịch dạy" của trang lớp có nút
  **"Điểm danh"** (cũng là đích khi bấm một buổi ở trang "Lịch dạy"), mở
  `/instructor/courses/[id]/sections/[sectionId]/meetings/[meetingId]`. Trang liệt kê học viên của lớp, mặc định
  chưa ai được đánh dấu; nút **"Có mặt cả lớp"** chỉ đánh dấu những người chưa có trạng thái; mỗi học viên có
  bốn nút **"Có mặt" / "Muộn" / "Vắng" / "Có phép"** và **"+ Thêm ghi chú"** (tối đa 200 ký tự, chỉ giáo viên thấy);
  các lựa chọn chỉ được ghi khi bấm **"Lưu điểm danh"**. Trên điện thoại hai nút này nằm ở thanh cố định cuối màn
  hình. Điểm danh mở từ 30 phút trước giờ học, sửa được đến 7 ngày sau khi buổi kết thúc; buổi đã huỷ thì không
  điểm danh được. Tab **"Học viên"** của trang lớp có thêm phần **"Chuyên cần"**: bảng Học viên / Có mặt / Muộn / Vắng / Có phép /
  Chuyên cần (tỉ lệ = (có mặt + muộn) / (có mặt + muộn + vắng), vắng có phép không tính) và khối cảnh báo
  khi có học viên vắng từ 2 buổi liên tiếp (chỉ gợi ý, không tự nhắn). Học viên thấy trạng thái của chính mình
  ở "Lịch học" (nhãn "Có mặt", "Đi muộn", "Vắng", "Vắng có phép" và mục "Chuyên cần của bạn"), không thấy ghi chú.
  Giáo viên bắt đầu buổi và đối chiếu lịch dạy: xem mục dưới.
- **Bắt đầu buổi và đối chiếu lịch dạy** (mới, CENTER C5): trên trang điểm danh của buổi có khối **"Bắt đầu buổi"** (ngay dưới tiêu đề,
  trước khối kết thúc buổi). Người có tên trong khoá (chủ khoá, đồng giảng viên, người chỉ dạy) bấm nút **"Bắt đầu buổi"** từ 30 phút
  trước giờ học đến hết giờ học; trước đó khối ghi "Nút mở từ ...", sau giờ học mà chưa ai bấm thì ghi "Chưa có ai bắt đầu buổi này".
  Người bấm đầu tiên thắng, bấm lại không ghi đè. Sau khi bấm, khối hiện tên người dạy, giờ bắt đầu và các nhãn **"Đúng giờ"**, **"Trễ"**
  (vào sau giờ bắt đầu quá ngưỡng), **"Kết thúc sớm"** (ra trước giờ kết thúc quá ngưỡng), **"Dạy thay"** (người bấm khác giáo viên dự
  kiến, kèm "thay cho ..."), **"Không check-in"** (buổi qua giờ mà không ai bấm). Bấm **"Kết thúc buổi"** thì ghi luôn giờ ra. Ngưỡng
  mặc định 15 phút, quản trị trường đổi trong khoảng 5–120. Giáo viên xem của mình ở trang **"Đối chiếu lịch dạy của tôi"**
  (`/instructor/doi-chieu`, liên kết ở đầu trang "Lịch dạy", đổi tuần bằng "Tuần trước", "Tuần sau", "Tuần này"). Quản trị trường (và Platform
  Admin) có mục **"Đối chiếu lịch dạy"** (`/org-admin/doi-chieu`) trong menu quản trị trường, chỉ hiện khi trường có loại "Trung tâm":
  ô **"Ngưỡng lệch giờ"**, bảng **"Theo giáo viên"** (số buổi, đúng giờ, trễ, kết thúc sớm, dạy thay, không check-in, chưa điểm danh) và
  danh sách **"Từng buổi"**; bấm một buổi để xem chi tiết và, khi giáo viên quên bấm, bổ sung người dạy, giờ bắt đầu, giờ kết thúc kèm
  **"Lý do bổ sung (bắt buộc)"** rồi bấm **"Lưu giờ dạy"** (buổi đó có nhãn "Quản trị bổ sung"). Buổi đã kết thúc mà chưa điểm danh học
  viên nào có nhãn **"Chưa điểm danh"**. Mục đích là đối chiếu với lịch để xếp dạy bù, không chấm công, không xếp hạng.
- **Kết thúc buổi, tổng kết và nhận xét sau buổi** (mới, CENTER C4): trên trang điểm danh của buổi có khối
  **"Kết thúc buổi"** (dùng được từ lúc buổi bắt đầu; hỏi xác nhận). Bấm xong buổi thành "Đã dạy", hệ thống chụp
  **tổng kết** từ giáo án (bài đã học, từ vựng cần ôn, bài tập về nhà kèm hạn riêng của lớp, giờ và nội dung buổi sau)
  và, nếu lớp bật công tắc **"Tự gửi tổng kết cho cả lớp khi kết thúc buổi"** (ở đầu tab "Lịch dạy" của trang lớp, mặc
  định bật, chỉ người quản khoá thấy), gửi email cho mọi học viên của lớp qua hàng đợi có retry; học viên vắng nhận thêm
  dòng "Em vắng buổi này, bài cần học bù: …". Mỗi học viên nhận tối đa một email tổng kết cho mỗi buổi; khối hiện
  "đã gửi / bỏ qua (đã tắt email) / lỗi" và nút **"Gửi tổng kết cả lớp"** hoặc **"Gửi lại phần lỗi"** (chỉ gửi người
  chưa nhận). Nút **"Nhận xét sau buổi"** mở `…/meetings/[meetingId]/notes`: danh sách học viên, nút
  **"Soạn nháp cho cả lớp"** tạo bản nháp riêng cho từng học viên có mặt hoặc đến muộn từ điểm danh, bài tập và nhãn
  nắm bài (Cần ôn lại / Nên luyện thêm / Nắm chắc) của chính em đó; không số liệu, không nhắc em khác, chỗ thiếu dữ
  liệu để trống; dùng AI khi còn hạn mức token của giảng viên và có cấu hình, không thì soạn theo mẫu. Mỗi học viên có ô
  ghi chú nhanh (kèm bốn gợi ý bấm sẵn) và nút **"Soạn lại"**, sửa chữ trực tiếp, **"Duyệt"** / **"Bỏ duyệt"**; nút
  **"Gửi tất cả đã duyệt"** chỉ gửi bản đã duyệt, bản nháp không bao giờ tự gửi. Học viên vắng không có bản tự động;
  thầy/cô có thể viết lời nhắn rồi **"Lưu lời nhắn"**. Bản đã gửi không sửa được: nút **"Đính chính"** tạo bản mới gửi
  kèm nhãn "Đính chính". Học viên đọc lại ở "Lịch học" (khối "Nhận xét của giáo viên" và "Tổng kết các buổi gần đây")
  và ở chuông thông báo; email có liên kết "Không nhận email này nữa" (chỉ tắt thư tự động, vẫn đọc trong ứng dụng).
  Người chỉ dạy (giảng viên trung tâm) kết thúc buổi và soạn nhận xét được cho buổi được xếp cho mình.
- **Mục tiêu học tập** (mới, CENTER C6): ở tab "Học viên" của trang lớp, dưới phần "Chuyên cần", có khối **"Mục tiêu học tập"**. Phần
  **"Mục tiêu của lớp"**: người quản khoá bấm **"Đặt mục tiêu của lớp"** (sau đó **"Đổi mục tiêu của lớp"** / **"Bỏ mục tiêu của lớp"**)
  để chọn khung (HSK 1–6, IELTS 4.0–9.0, TOEIC 400–900, CEFR A1–C2 hoặc tự đặt), cấp độ, hạn (không bắt buộc) và số giờ mỗi
  tuần; mục tiêu lớp chỉ là gợi ý. Bảng bên dưới liệt kê từng học viên: mục tiêu (nhãn "theo lớp" nếu chưa đặt riêng), **nhận định**
  ("Đang vượt kế hoạch" / "Đang đúng kế hoạch" / "Đang chậm so với kế hoạch" / chưa đủ dữ liệu / đã qua hạn) và nhãn từng kỹ năng
  (Cần ôn, Nên luyện thêm, Vững; không có phần trăm); học viên chưa có mục tiêu riêng có nút **"Đặt mục tiêu"** để giáo viên đặt hộ
  (người chỉ dạy làm được cho lớp mình được xếp). Nhận định so số giờ học thật (từ `lesson.engaged`, kể từ lúc đặt mục tiêu) với
  `số giờ mỗi tuần × số tuần đã trôi`: từ 1,15 lần là vượt, từ 0,8 là đúng kế hoạch, dưới đó là chậm; chưa đủ 1 tuần hoặc không đặt giờ
  thì không nhận định. Phía học viên có mục **"Mục tiêu"** trong menu (`/me/muc-tieu`, chỉ hiện khi học ở lớp
  có lịch): với mỗi khoá hiện mục tiêu hiệu lực (riêng, hoặc gợi ý của lớp kèm nút **"Dùng mục tiêu này"** và **"Tự đặt mục tiêu riêng"**),
  số tuần còn lại, số giờ đã học, nhận định và nhãn từng kỹ năng; nút **"Đổi mục tiêu"**, **"Đã đạt"**, **"Lưu trữ"**, **"Xem lịch sử"**
  (mọi lần đặt và đổi, kèm giá trị cũ và mới); mục tiêu đã đóng có **"Theo đuổi lại"**; **"Mục tiêu chung"** không gắn khoá chỉ chính học
  viên xem. Mục tiêu bị xoá hẳn khi xoá tài khoản và có trong bản xuất dữ liệu cá nhân. Chưa có: cảnh báo học viên lệch kế hoạch hai tuần
  liền, gợi ý bài luyện theo mục tiêu, kết quả thi thử trong tiến độ.
- **Phân phối chương trình** (mới, CENTER K): mục **"Giáo trình"** trong menu LMS (chỉ hiện khi bật tính năng trung tâm) mở trang
  **"Giáo trình"** (`/instructor/giao-trinh`): mỗi khoá thầy/cô có tên (trừ khoá lưu trữ) là một thẻ ghi trạng thái, số buổi và số bài chưa
  xếp ("Chưa phân phối", "n buổi theo chương" hoặc "n buổi · còn m bài chưa xếp"), nút **"Phân phối chương trình"** (người chỉ dạy thấy
  "Xem phân phối chương trình", thẻ ghi "chỉ xem"). Nút mở `/instructor/giao-trinh/khoa/[courseId]`: tiêu đề là tên khoá, liên kết
  **"Mở nội dung khoá"** (người quản khoá), rồi bảng "buổi nào học bài nào" cho **mọi lớp** của khoá. Mỗi buổi là một thẻ **"Buổi N"** gồm
  ô **"Chủ đề buổi (không bắt buộc)"** (trên điện thoại nằm dòng riêng), danh sách bài theo thứ tự (kèm tên chương, nhãn "Đang ẩn với học
  viên"), mũi tên đổi thứ tự, dấu X bỏ bài, **"Thêm bài"** (cùng bộ chọn với nút "Kế hoạch") và **"Bỏ buổi"**. Chia nhanh: nhập
  **"Số buổi"** rồi bấm **"Chia bài theo số buổi"** — mọi bài đang hiện của khoá được chia liền mạch theo đúng thứ tự, các buổi chênh nhau
  nhiều nhất một bài (48 bài, 24 buổi → 2 bài mỗi buổi); kết quả chỉ nằm trên màn hình cho tới khi bấm **"Lưu phân phối"** (thanh dính
  cuối màn hình, kèm dòng đếm số buổi, số bài chưa xếp và thông báo đã lưu). **"Thêm buổi"** nằm cuối danh sách; **"Xoá phân phối"**
  (khi khoá đã có bảng; hỏi xác nhận) nằm cạnh nút chia nhanh. Khoá đang theo chương (giáo trình dựng sẵn) thì bảng mở ra chép sẵn từ các
  chương, kèm dòng giải thích. Thứ tự ưu tiên giáo án của một buổi: kế hoạch riêng của buổi (nút "Kế hoạch") → phân phối chương trình
  của khoá → chương cùng số buổi (chỉ khi khoá chưa có bảng). Lưu hoặc xoá bảng không đổi buổi đã kết thúc. Chỉ người quản khoá (chủ khoá,
  đồng giảng viên, Platform Admin) sửa; người chỉ dạy chỉ xem. Ở tab "Lịch dạy" của trang lớp, người quản khoá có nút **"Sửa phân phối
  chương trình"** cạnh "+ Thêm buổi dạy bù". "Duplicate" và "Dùng giáo trình này" mang bảng sang bản sao. Nhãn ở nút "Kế hoạch" vẫn ghi
  "Theo giáo trình" khi buổi đang theo phân phối. Chưa có: kéo thả; lớp vào muộn bắt đầu từ buổi khác 1.
- **Kế hoạch giảng dạy của từng buổi** (mới, CENTER J): ở tab **"Lịch dạy"** của trang lớp, mỗi buổi chưa huỷ có nút **"Kế hoạch"** mở phần
  soạn ngay dưới dòng buổi: danh sách bài theo thứ tự (kèm tên chương, nhãn "Đang ẩn với học viên"), ô **"Chủ đề buổi (không bắt buộc)"**,
  **"Thêm bài"** (cây chương và bài của khoá, ô tìm, chọn nhiều bài; bài đã có hiện "đã có"), mũi tên đổi thứ tự, dấu X bỏ bài, **"Lưu kế hoạch"**
  và **"Đặt lại theo giáo trình"**. Nhãn **"Theo giáo trình"** (chương cùng số buổi, như trước) hoặc **"Đã tuỳ chỉnh"** (danh sách riêng của buổi):
  lần đầu sửa, danh sách theo giáo trình được chép thành danh sách riêng, và bỏ hết bài thì buổi trống chứ không quay về giáo trình. Danh sách gắn
  theo buổi (không theo số buổi) nên huỷ hay thêm buổi không làm lệch; một bài một lần trong một buổi nhưng được ở nhiều buổi; tối đa 30 bài; chủ đề
  tối đa 120 ký tự. Khoá tự tạo (không có chương đánh số buổi) và buổi dạy bù cũng có kế hoạch được. Chỉ người quản khoá (chủ khoá, đồng giảng
  viên, Platform Admin) sửa; người chỉ dạy xem buổi được xếp cho mình. Buổi đã kết thúc hoặc đã huỷ bị khoá. Dòng "Giáo án:" dưới buổi, calendar
  ("Bài của buổi"), tổng kết gửi lớp và nhận xét sau buổi đều đọc kế hoạch này. Cập nhật giáo trình có bản mới bỏ qua chương có bài đang nằm
  trong kế hoạch tuỳ chỉnh của một buổi (báo "có bài đang nằm trong kế hoạch giảng dạy của một buổi").
- **Học viên** (tab "Học viên"): trạng thái Đang học / Đã hoàn thành / Bỏ học / Đã hoàn
  tiền / Hết hạn truy cập; tìm theo tên hoặc email; "Gán lớp", "Xoá khỏi khoá học",
  "Tải danh sách học viên".
- **Diễn đàn** ("Forum Q&A"): học viên bấm "💬 Thảo luận" trong bài rồi "Đăng câu hỏi". Giảng viên vào
  "Forum Q&A": bốn thẻ số (Tổng thread / Chưa giải đáp / Đã xử lý / Stale), hộp chọn "Tất cả khoá học", lọc
  Tất cả / Chưa giải đáp / Đã xử lý và nút "Stale >48h", liên kết "Mở thread"; trong chủ đề bấm **"Đánh dấu là
  câu trả lời"** để chuyển sang "Đã xử lý".
- **Ghi chú theo vùng chọn và Hỏi AI** (cho học viên đã ghi danh và chủ khoá): bôi đen
  một đoạn chữ trong bài (hoặc bấm đúp một từ) → menu hiện ngay dưới đoạn chọn (bấm chuột phải cũng
  mở được) → **"Viết annotation"**, **"Hỏi AI về đoạn này"** hoặc **"Góp ý đoạn này"** (gửi góp ý về nội dung cho
  đội Limio). Ghi chú có hai chế độ **"Riêng tư"** và **"Cả lớp"** ("Chia sẻ với cả lớp").
  Không có trong chế độ xem trước. Ngoài ra có khung nổi **"Trợ giảng AI"** (tính vào
  Token AI).
- **KHÔNG có tính năng thông báo lớp.** Không viết.

## 10. Theo dõi, gamification, chứng nhận, e-portfolio, trang chủ

- **Trang chủ giảng viên** (`/instructor/dashboard`): một cột hẹp ở giữa, nhiều khoảng trắng. Từ trên xuống:
  lời chào theo giờ Việt Nam ("{Chào buổi sáng/chiều/tối}, {tên}") và câu "Thầy/cô muốn tìm gì, hoặc làm gì hôm nay?";
  **ô tìm kiếm lớn** (ô nhập "Tìm khoá học, bài, đề thi… hoặc hỏi Lily cách làm", nút "Hỏi Lily" bên phải); dòng lối
  tắt "Tạo slide", "Tạo đề thi", "Tạo khoá học", "Hoạt động trên lớp"; và **"Khoá học gần đây"** (3 khoá vừa sửa, có "Tất
  cả khoá học (n)" hoặc "Quản lý khoá học").
  - **Ô tìm kiếm** tìm trong khoá học, bài học, đề thi và slide của chính giảng viên; gõ không dấu vẫn ra ("thiet ke"
    ra "Thiết kế"). Bấm vào ô khi còn trống thì hiện gợi ý "Hay làm". Dùng mũi tên lên/xuống rồi Enter để mở một dòng.
    Dòng cuối "Hỏi Lily: “…”" (hoặc Enter khi chưa chọn dòng nào, hoặc nút "Hỏi Lily") chuyển câu đang gõ cho Lily
    và mở ngăn kéo chat.
  - **Hai nút trên thanh đầu trang** (ở mọi trang giảng viên): **chuông thông báo** và nút **"Lịch"**. Chuông của giảng
    viên liệt kê các việc đang chờ, mới nhất trước: bài tập chờ chấm ("{tên} đã nộp bài tập"), tự luận trong đề thi chờ
    chấm ("{tên} cần chấm tự luận"), bài nộp nhiệm vụ Đấu trường cần duyệt tay, câu hỏi diễn đàn mới, **ca thi sắp
    diễn ra trong 24 giờ** ("Ca thi {giờ} hôm nay") và một dòng gộp **"{n} học viên không hoạt động quá 14 ngày"**.
    Số trên chuông là số mục mới kể từ lần mở chuông gần nhất (dòng học viên im ắng không tính vào số này). Nút
    **"Lịch"** mở lịch tuần (đổi được sang Tháng; "Hôm nay"; chỉ hiện hạn bài tập và bài kiểm tra; tài khoản thuộc
    trường thấy nhãn "Tuần N").
  - **Dịp Giáng sinh** (15/12 đến hết 01/01): logo quả chanh đội mũ, thanh đầu trang màu xanh thông, trang chủ giảng viên có
    tuyết rơi và một cây thông cạnh logo. Bấm cây thông ("Tắt tuyết rơi" / "Bật tuyết rơi") để tắt hoặc bật lại tuyết trên máy đó.
  - Trang chủ **không còn** dải số liệu, khối "Gamification theo khoá", "Hoạt động gần đây" và lịch nằm sẵn trên trang
    (xem gamification ở tab Gamification của từng khoá; xem học viên ở trang "Enrollments").
- **Tiến độ:** tab Học viên, danh sách lớp (cột "Tiến độ"), tab Grade (có "Tải bảng
  điểm quiz" và "Tải bảng điểm bài tập"), trang chủ giảng viên.
- **Gamification — giảng viên chỉ xem, không cấu hình** (không chỉnh XP, huy hiệu hay
  nhiệm vụ). Tab Gamification có lọc "Lớp", "Tải CSV", các thẻ: Học viên, Tổng XP, XP
  trung bình, Badge đã cấp, Đang có streak, Phân bố level; bảng từng học viên mở rộng
  được ("Badge trong khoá này", "20 giao dịch XP gần nhất"); nhãn "Ẩn khỏi BXH". Học viên
  thấy: `/xp-guide` "Cách tính điểm (XP)", `/leaderboard` "Bảng xếp hạng" (Hôm nay / Tuần
  này / Tháng này / Mọi thời), `/me/badges` "Huy hiệu của bạn", "Nhiệm vụ hôm nay" (3
  nhiệm vụ cố định: "Học 1 bài", "Vượt 1 quiz", "Khắc phục lỗi tư duy"). Chuỗi ngày học
  (streak) chỉ là số liệu, không cấp XP. Giảng viên chỉ đặt điểm XP ở **Đấu trường**.
- **Hồ sơ năng lực (e-portfolio)**: chỉ phía học viên, menu "e-Portfolio của tôi", `/me/portfolio` ("e-Portfolio
  của bạn"), trang công khai `/p/{slug}`. Học viên bật công tắc "Công khai", viết "Dòng giới thiệu" / "Giới
  thiệu ngắn", chọn **khoá đã hoàn thành có chứng nhận** để "Đang khoe", mỗi khoá tối đa **2 bài** (được chọn
  cả bài chưa chấm), mỗi bài có câu giới thiệu riêng; bài Đấu trường gộp theo đấu trường. Trang công khai
  **không hiện điểm và nhận xét của giảng viên** (bài đã chấm có nhãn "GV đã chấm"). Giảng viên không phải cài
  gì và chưa có mục xem phía giảng viên.
- **Chứng nhận:** tự cấp khi học viên hoàn thành khoá ("Xem chứng nhận"), tải PDF, có
  trang xác minh `/verify/{số chứng nhận}`. Không có cài đặt phía giảng viên.
- **Token AI** (`/me/ai-tokens`, tiêu đề trang "Lượt hỏi AI"): "Còn lại tháng này" (so với hạn mức, thanh phần
  trăm đã dùng), "Đã mua thêm" (không mất khi sang tháng), "Ước tính còn dùng được" (lượt hỏi AI), "Các gói",
  "Xác nhận đặt mua" → "Đã tạo đơn" (thanh toán chuyển khoản kèm mã đơn), "Lịch sử đơn" (ghi hình thức
  "Chuyển khoản" hoặc "SePay"). Khi Limio đã bật cổng SePay, mỗi gói có nút "Thanh toán qua SePay (QR, thẻ)"
  thay cho "Đặt mua": trả xong ở trang SePay là quay về, token tự cộng sau vài giây, không cần chờ quản trị
  viên đối soát. Chỉ có khi quản trị viên mở trang — đừng hứa với mọi giảng viên.
- **Cài đặt tài khoản** (`/me/settings`, "Cài đặt"): "Hướng dẫn sử dụng" với nút "Xem lại hướng dẫn", "Hồ sơ
  công khai" (Ảnh đại diện, tên hiển thị, email), công tắc "Ẩn khỏi bảng xếp hạng", "Quyền riêng tư", "Mật
  khẩu" (tối thiểu 8 ký tự).
- **Chọn tổ chức khi vào quản trị đơn vị** (`/org-admin`): khu quản trị luôn làm việc với MỘT tổ chức. Platform Admin vào lần đầu thấy màn
  **"Chọn tổ chức để quản trị"** (danh sách mọi tổ chức, có ô tìm khi nhiều), bấm **"Vào"** ở tổ chức muốn quản trị; mỗi lần vào một tổ chức mà mình
  không được gán làm quản trị đều được ghi lại. OrgAdmin chỉ thấy tổ chức mình được gán và tự vào tổ chức đầu tiên theo tên. Menu bên trái hiện
  tên tổ chức đang chọn và chỉ các mục hợp với loại của tổ chức đó (trường thường, trung tâm hay nhà xuất bản); nút **"Đổi tổ chức"** dưới tên
  tổ chức dẫn về màn chọn (có khi quản trị được nhiều tổ chức hoặc là Platform Admin).
- **Space của tổ chức** (chỉ **Platform Admin** đặt, ở mục "Space" của trang tổ chức `/admin/orgs/<id>`; quản trị tổ chức không thấy mục này): trang riêng `/s/<địa chỉ>` có tên, màu, logo, chữ giới thiệu và danh sách khoá. Ô **"Nạp mẫu có sẵn…"**
  chia hai nhóm: **"Mẫu theo loại"** (chữ khởi đầu hợp với loại tổ chức: trường thường, trung tâm hoặc nhà xuất bản; chỉ thay chữ, khoá và logo đang có được giữ)
  và **"Mẫu dự án"** (MICRO4ASIA, HSK 3.0; nạp trọn bộ). Tổ chức chưa từng cấu hình space thì form mở sẵn mẫu theo loại; bấm **"Lưu"** mới áp dụng.
  Nạp mẫu khi form đã có chữ thì hỏi xác nhận trước.
- **Quản trị trường** (`/org-admin/settings`, "Thương hiệu & kỳ học"): thương hiệu cho bài giảng Limio-Live
  (mục 14), "Kỳ học & lịch" (Tuần 1 = tuần Thứ Hai–Chủ Nhật chứa ngày bắt đầu), giới hạn mạng khi vào thi.
  Giảng viên không tự đặt được.

## 11. Tạo bài học từ tài liệu ("Văn bản — AI hỗ trợ", mới)

Chọn "Văn bản — AI hỗ trợ" trong "+ Thêm hoạt động/tài nguyên" **không mở form dán chữ trong hộp thoại nữa**
mà chuyển sang trang riêng `/instructor/courses/{id}/lessons/{lessonId}/from-document` ("Tạo bài từ tài liệu",
thanh bước **Tài liệu → Dàn ý → Bài học**). Mỗi tài liệu chỉ ra **một bài học**, không gợi ý cắt bài; tài liệu
tối đa **4.000 từ** (dài hơn thì báo lỗi, giảng viên tự chia tệp).

**Tệp Word (.docx) và Markdown (.md) đi đường riêng, không qua AI và không có bước Dàn ý:** nút ở bước một
ghi **"Đưa vào bài học"**; tệp vào thẳng một bài, giữ nguyên tiêu đề, bảng, ảnh, danh sách như trong tệp (tên
tài liệu ở dòng đầu được bỏ vì bài đã có tên). Thanh bước chỉ còn **Tài liệu → Xem trước**; màn xem trước có tên
tệp, số từ, số ảnh, nút bảng màu và **"Áp dụng vào bài học"**, "Dùng tài liệu khác". **AI chỉ chạy khi giảng viên bấm**
(mỗi lần tốn một lượt hỏi AI): nút **"Thêm Mục tiêu và Tổng kết"** (AI rút từ chính chữ của bài; hộp Mục tiêu ở
đầu bài, hộp Tổng kết ở cuối; bấm lại ghi "Tạo lại Mục tiêu và Tổng kết", còn có "Bỏ Mục tiêu và Tổng kết"); và
**bấm vào một đoạn** trong bài (đoạn được viền xanh) để hiện thanh **"Nhờ AI sửa đoạn đã chọn"** với bốn việc:
"Viết ngắn hơn", "Dễ hiểu hơn", "Thêm ví dụ", "Sửa chính tả". AI trả bản đề xuất cạnh "Bản hiện tại"; giảng
viên bấm **"Dùng bản này"** hoặc "Bỏ", không có gì tự thay đổi. Đoạn có liên kết, ảnh hay ký hiệu đặc biệt thì
chưa nhờ AI được. Phần dưới đây là đường của PDF, .txt và văn bản dán.
1. **Bước Tài liệu** ("Biến tài liệu thành bài học"): kéo thả hoặc chọn tệp (Word .docx, PDF, .txt, .md, tối
   đa 10 MB; ảnh trong Word được giữ) hoặc dán vào ô "Dán nội dung bài vào đây...". Cần ít nhất 200 ký tự. PDF
   chụp ảnh không đọc được chữ, phải dán văn bản. Chọn **"Mẫu bài"** (một lần cho cả bài): "Bài lý thuyết"
   (Mục tiêu → các mục → Tổng kết), "Bài hướng dẫn thực hành" (Mục tiêu → Chuẩn bị → Các bước → Lỗi thường gặp
   → Tổng kết), "Bài ôn tập" (Ý chính cần nhớ → Câu hỏi thường gặp → Tự kiểm tra). Bấm **"Đọc tài liệu và lập
   dàn ý"** (tài liệu dài mất khoảng một phút).
2. **Bước Dàn ý** (hai cột). Trái: sửa "Tên bài học", "Mục tiêu học tập" ("+ Thêm"), từng mục (kéo thả đổi
   thứ tự, "Tiêu đề mục", "Ý chính của mục", "+ Thêm ý", "Xoá mục", "Thêm mục"). Đoạn tài liệu AI bỏ sót được
   tự nối vào mục đứng trước, giảng viên không phải gán từng đoạn.
   Phải: thẻ "Xem trước" và "Tài liệu gốc" (đoạn chưa thuộc mục nào có "Gán vào mục…"). "Đổi mẫu" → "Lập lại
   dàn ý"; "Dùng tài liệu khác" để làm lại. Bản nháp tự lưu ("Đã lưu"), mở lại trang làm tiếp được. Chọn **"Cách
   viết"**: "Giữ nguyên lời" hoặc "Biên tập cho mạch lạc"; tick "Thêm Mục tiêu và Tổng kết"; màn hiện "Dự kiến
   khoảng N token khi tạo bài". Tick "Tôi đã xem dàn ý" rồi bấm **"Chốt dàn ý"** (chỉ bật khi dàn ý không lỗi).
3. **Bước Bài học:** bấm **"Tạo bài"**, AI viết từng mục theo tiến độ; kết quả ở thẻ "Bài học" (xem trước, đối
   chiếu tài liệu gốc). Đổi ý: "Quay lại dàn ý", "Tạo lại" (hỏi xác nhận, tốn thêm token). Bấm **"Áp dụng vào bài
   học"** — bài thứ nhất thành một khối Văn bản mới ở cuối bài. Nếu dàn ý có nhiều bài thì nút ghi "Áp dụng N bài
   học": các bài sau thành bài MỚI cùng chương, đang ẨN với học viên cho tới khi giảng viên bật "Hiện bài này" (nút xanh ngay cạnh nhãn "Đang ẩn" ở đầu bài,
   hoặc công tắc cùng tên trong menu "⋮").
4. **Giao diện của bài** (nút "Giao diện", "Bảng màu và kiểu chữ của cả bài"): 6 bảng màu (Xanh Limio, Giấy ấm,
   Rừng thông, Hoàng hôn, Sinh động, Trang nhã); 3 kiểu chữ (Hiện đại, Dễ đọc, Học thuật); 7 bố cục (Văn bản,
   Chữ và ảnh, Thẻ khái niệm, So sánh hai cột, Các bước, Hỏi và đáp, Số liệu nổi bật); 5 loại hộp (Mục tiêu
   học tập, Tổng kết, Lưu ý, Ví dụ, Định nghĩa). Giảng viên **không phải chọn bố cục từng mục** — AI tự chọn.
5. **Sửa sau khi áp dụng** (hàng khối bài → "Mở trình soạn" hoặc bút chì): "+ Chèn khối" ("Mục mới, chọn bố
   cục", "Hộp", "Ảnh có chú thích"); thanh "Mục" có "Bố cục của mục", **"Nhờ AI"** (sửa MỘT mục: "Viết ngắn
   hơn", "Dễ hiểu hơn", "Thêm ví dụ", "Sửa chính tả"; so sánh "Bản hiện tại" / "Đề xuất của AI", "Dùng bản
   này" hoặc "Bỏ"), "Thêm phần vào mục", di chuyển, xoá; Ctrl+Z hoàn tác. **"Lịch sử phiên bản"** giữ tối đa
   30 bản gần nhất (bản AI tạo luôn được giữ), "Khôi phục bản này". **"Làm lại từ dàn ý"** dựng dàn ý từ chính
   bài này, bài cũ giữ cho tới khi "Áp dụng (thay nội dung bài)". Bài AI kiểu cũ có nút "Chuyển sang dạng mới".
   "Định dạng bằng AI" chỉ còn khi sửa bài AI kiểu cũ có định dạng phức tạp — không hướng dẫn như đường chính.

## 12. Ngoại ngữ (LANG, mới)

- **Khối bài học:** "Audio (bài nghe)" (tiêu đề; đường dẫn https hoặc tải mp3/m4a/ogg/webm; "Lời thoại (không
  bắt buộc)"; tick "Cho học viên xem lời thoại" — bỏ tick với bài nghe hiểu thì lời thoại không tới học viên; lời thoại cách nhau bằng dòng trống thì học viên ở Limio Language thấy được đánh số ①②… để thầy/cô viết "đoạn ②" trong "Giải thích đáp án") ·
  "Từ vựng (bảng từ)" ("Tiêu đề khối", "Nhãn cột phiên âm" như Pinyin/IPA/Furigana; "Cách thêm từ": "Gõ từng
  từ", "Dán từ Excel" 2/3/4 cột cách nhau tab hoặc `|` rồi "Thêm vào danh sách", "Nhập bằng AI"; "Thêm ví dụ và
  ghi chú", "Thêm audio" từng từ, "Xem trước như học viên"; từ trùng thì hỏi "Vẫn thêm … từ trùng" hoặc "Bỏ
  qua từ trùng") · "Hội thoại" ("Tiêu đề hội thoại", "Nhãn dòng phiên âm", "Hướng dẫn cho học viên", "Audio cả
  đoạn"; "Gõ từng lượt" hoặc "Dán cả đoạn" dạng `A：lời`; "Người nói", "Lời thoại", "Bản dịch", audio từng
  lượt; tô sáng theo lượt; có audio cả đoạn thì panel "Đặt mốc thời gian": nghe rồi "Đánh dấu lượt kế" hoặc
  phím M).
- **"Nhập bằng AI"** cho từ vựng: dán văn bản (tối đa 20.000 ký tự), tick "Điền phiên âm và nghĩa còn thiếu"
  (ô do AI điền được đánh dấu), "Phân tích bằng AI", xem trước, chọn dòng rồi "Thêm N dòng đã chọn". AI không
  tự lưu.
- **Chế độ ngoại ngữ:** ô "Chế độ ngoại ngữ" trong biểu mẫu "Sửa" của tab Tổng quan (cần bật "Cá nhân hoá học
  tập" trước; khi bật chế độ ngoại ngữ, ô cá nhân hoá bị khoá). Khi bật, thanh trên bài học có ô "Kỹ năng"
  (Không gán, Nghe, Nói, Đọc, Viết) và học viên có trang "Hồ sơ 4 kỹ năng" (chỉ nhãn Cần ôn / Nên luyện thêm /
  Vững, không hiện %), khối "Luyện hôm nay". Flashcard "Ôn từ vựng" (lịch ôn cách quãng) không phụ thuộc chế
  độ này.
- **Bài luyện** (LANG, soạn bằng editor riêng; đã đối chiếu mã 2026-11-10): Bài luyện là **học liệu nằm trong bài**, không phải
  đề thi, nên **không** qua mục Đề thi. Trong bài, "+ Thêm hoạt động/tài nguyên" có ô **"Bài luyện"**: chỉ hỏi "Tiêu đề bài
  luyện (không bắt buộc)", sau khi lưu mở thẳng trang **"Soạn bài luyện"** (`/instructor/courses/{id}/bai-luyen/{khối}`); hàng khối
  trong bài có tóm tắt "n đoạn · m câu hỏi" (hoặc cảnh báo "Chưa có câu hỏi — học viên chưa thấy bài luyện này") và nút **"Soạn bài
  luyện"**. Trang soạn có "Thêm đoạn văn / bài nghe" (tiêu đề; ô nội dung có thanh định dạng: đậm, nghiêng, gạch chân, gạch ngang, tô nổi, nút "Màu chữ" (9 màu), "Tô màu" (6 màu), nút "Cỡ chữ" (mở ra chọn Nhỏ/Thường/Lớn/Rất lớn cho đoạn chữ đang chọn, mỗi mức hiện sẵn chữ ở đúng cỡ), tiêu đề lớn/nhỏ, danh sách chấm/số, nút "Bảng" (chèn bảng tối đa 20 hàng × 8 cột, thêm/xoá hàng và cột), ảnh bằng nút ảnh hoặc dán/kéo thả vào ô, hỏi mô tả ảnh, PNG/JPG/WebP/GIF; dán từ Word giữ đậm, nghiêng, tiêu đề, danh sách; các nút "Tải audio", **"Tải video lên"** (MP4, WebM, MOV, MKV, OGV, tối đa 100 MB) và **"Dán link video"** (YouTube, Vimeo, Google Drive, OneDrive hoặc link tệp .mp4/.webm), mỗi thứ hỏi mô tả (alt text). "Tải audio", "Tải video lên" và "Dán link video" (nút có biểu tượng móc xích) đều mở hộp thoại có ô mô tả (bắt buộc; link video thêm ô "Link video") và ô "Transcript (tuỳ chọn)" cao nhiều dòng, có nút "Tải lên"/"Chèn video"/"Huỷ"; sau đó thẻ audio và thẻ video đều có nút "Transcript" (sửa lời thoại bất cứ lúc nào) và nhãn "Có transcript"/"Chưa có transcript". Bấm "Tải audio" hoặc "Tải video lên" thì hộp thoại hiện ngay định dạng và dung lượng cho phép (audio MP3, OGG, WAV, M4A, WebM tối đa 25 MB; video MP4, WebM, MOV, MKV, OGV tối đa 100 MB), có nút "Chọn tệp audio"/"Chọn tệp video"; tệp sai định dạng hoặc quá nặng bị báo ngay cạnh ô chọn và không tải lên. Ảnh PNG, JPG, WebP, GIF tối đa 5 MB (ảnh lớn tự thu nhỏ). Học viên chỉ thấy dòng "Xem transcript" (tự bấm mở/ẩn) khi luyện, không thấy trong lúc thi thử có giờ. Ảnh, audio, video đều có nút "Xoá" trên khối (hoàn tác bằng Ctrl/Cmd+Z); tệp không còn được đoạn nào dùng sẽ được dọn khi lưu đoạn. Ảnh tự vừa khung (cao tối đa 28rem, bấm để xem toàn cỡ), ảnh lớn hơn 2000 px được thu nhỏ khi tải lên; "Phát audio": nghe tự do /
  giới hạn số lần / nghe 1 lần), mỗi đoạn có "Thêm câu hỏi vào đoạn này"; ngoài đoạn còn "Thêm câu hỏi không thuộc đoạn". Dạng câu:
  một đáp án, nhiều đáp án, Đúng/Sai/Không có thông tin, điền khuyết, trả lời ngắn, **"Tự luận"** (câu trả lời mở; từ 11/11/2026, xem dưới; từ 14/11/2026 form câu có thêm khối **"Hội thoại đóng vai (tuỳ chọn)"**: ô **"Kịch bản hội thoại"** mỗi dòng một lượt "A: …" hoặc "B: …", hai ô "Tên vai A (tuỳ chọn)" / "Tên vai B (tuỳ chọn)", và "Audio lượt n" cho từng lượt; có từ 2 lượt thì học viên chọn đóng A hoặc B, nghe vai kia, ghi âm lượt của mình, thấy từ nào máy nghe được và bấm "Nhận xét bằng AI"; từ 14/11/2026 khối này nằm trong ô chọn **"Hội thoại với bạn ảo (tuỳ chọn)"** với ba lựa chọn "Không (câu mở thường)", "Đóng vai theo kịch bản" và **"Nói tự do với bạn ảo (chatbot)"**: kiểu sau có ô "Tình huống", "Lời mở đầu của bạn ảo (tiếng Anh)", "Tên vai của bạn ảo (tuỳ chọn)", "Tên vai của học viên (tuỳ chọn)", "Số lượt tối đa (4–12)", "Cụm mục tiêu" và các ô gợi ý tuỳ chọn từ 14/11/2026: **"Đoạn nói mẫu (tiếng Anh, 3–5 câu; bọc mẫu câu trong **…** để tô sáng)"** kèm ô tải **"Audio đoạn nói mẫu"** (học viên nghe và đọc đoạn này trước khi nói, có nút "Ẩn chữ"/"Hiện chữ"), **"Ý tưởng gợi ý (tiếng Việt, mỗi dòng một ý)"** (tối đa 4 ý), **"Mẫu câu (mỗi dòng: câu tiếng Anh có ___ | nghĩa tiếng Việt)"** (tối đa 8 mẫu; chỗ trống `___` học viên phải điền mới gửi được) và **"Cụm từ hữu ích (mỗi dòng: cụm từ | nghĩa)"** (tối đa 12 cụm, nên là cụm dùng được ngay chứ không phải từ đơn) và **"Từ vựng (mỗi dòng: từ | nghĩa)"** (tối đa 12 từ); học viên thấy công thức "Trả lời, thêm một lý do hoặc ví dụ, hỏi lại" ở mọi phiếu; phiếu có gợi ý chỉ hiện hai nút **"Chuẩn bị"** và **"Bắt đầu"**, bấm "Chuẩn bị" mở **một cửa sổ duy nhất** "Chuẩn bị trước khi nói" gồm công thức, hai bước "nghe và đọc đoạn mẫu" (trình nghe audio, chữ có mẫu câu tô sáng, nút "Ẩn chữ"/"Hiện chữ") và "xem mẫu câu, cụm từ hữu ích và từ vựng" (các mục "Ý tưởng", "Mẫu câu" có ✓ khi đã dùng và nút nghe thử từng mẫu, "Cụm từ hữu ích", "Từ vựng"), cuối cửa sổ có nút "Bắt đầu"; sau khi bắt đầu, nút "Chuẩn bị" (không kèm số) nằm ở đầu khung chat để mở lại khi bị bí; bấm một mẫu câu, cụm từ hay từ vựng trong cửa sổ thì chèn vào ô nhập rồi đóng cửa sổ; bấm một mẫu câu, cụm từ hay từ vựng để chèn vào ô nhập, và với khoá tiếng Anh có thêm khay chip **"Khi bị bí"** (câu câu giờ, nhờ nhắc lại, hỏi lại); học viên bấm **"Bắt đầu"** thì bạn ảo nói trước, chữ hiện dần như đang gõ và được đọc thành tiếng (từ 14/11/2026; có nút "Nghe" từng câu và "Giọng bạn ảo: bật/tắt"), rồi trò chuyện với chatbot đóng vai bằng cách gõ hoặc nói, thấy cụm nào đã dùng và bấm "Nhận xét bằng AI" ở cuối), sắp xếp, ghép cặp, số, kéo thả điền (từ 10/11/2026 học viên làm được đủ các loại này, kể cả sắp xếp, ghép cặp và kéo thả điền); không có ô điểm, skill, giờ, phần). Mỗi câu có ô **"Giải thích đáp án"** hiện cho học viên sau khi kiểm tra. Câu **"Tự luận"** thay ô đó bằng **"Bài mẫu (Sample answer)"** (học viên thấy sau khi bấm "Kiểm tra câu n", dưới câu trả lời của chính họ) và có thêm: **"Audio bài mẫu"** (nút "Tải tệp audio lên" hoặc "Chọn tệp khác"; MP3, OGG, WAV, M4A, WebM tối đa 25 MB, sai định dạng hay quá nặng bị báo ngay và không tải; có trình nghe thử và nút "Xoá"; tệp không còn dùng được dọn khi lưu hoặc xoá câu), **"Tiêu chí đánh giá cho AI"** (điều AI cần xét khi góp ý, ví dụ "Nêu ít nhất ba mốc thời gian"; để trống thì AI chỉ dựa vào đề và bài mẫu), "Số từ tối thiểu (0 = không yêu cầu)" và hai ô tích **"Cho trả lời bằng giọng nói"** và **"AI nhận xét câu trả lời"** (mặc định bật; tắt ô nào thì học viên không thấy phần đó). Chưa có nút tạo giọng đọc tự động từ bài mẫu: phải tải tệp audio lên. Mũi tên lên/
  xuống đổi thứ tự đoạn và câu; "Sửa", "Xoá" (xoá đoạn hoặc câu có hộp xác nhận nói rõ kết quả luyện của học viên cũng mất); nút
  **"Xem trước"** mở đúng giao diện học viên, chấm được nhưng không lưu gì. Học viên chỉ thấy bài luyện khi có ít nhất một câu và
  làm ngay trong trang bài: đoạn văn bên cạnh câu hỏi, bấm "Kiểm tra câu n". Bài luyện **không vào sổ điểm**. Bài có Bài luyện thì học viên đã ghi danh chỉ "Đã xong" khi đã bấm kiểm tra mọi câu của các khối luyện (cuộn hết trang không còn đủ); đầu trang bài có mục "Bài luyện" kèm số câu đã kiểm tra trên tổng số câu (ví dụ 2/5) và thanh phần trăm gộp mục này; khối ẩn hoặc chưa có câu thì không tính; bài đã xong từ trước giữ nguyên (đã đối chiếu mã 2026-11-14). Với khoá bật "Cá nhân
  hoá", lần kiểm tra đầu của mỗi câu được tính vào nhãn kỹ năng của **bài chứa khối** (nhãn chỉ hiện khi đủ 5 lượt). Nhân bản
  bài hoặc nhân bản khoá **sao chép cả Bài luyện** (bản sao độc lập với bản gốc). Xoá khối xoá luôn nội dung và kết quả luyện.
- **Thi thử** (HSK, IELTS, TOEIC, Tuỳ chỉnh): trang đề thi của khoá (`/instructor/courses/{id}/exams/new`) có
  "Tạo đề thi thử từ khung" — chọn khung, nhập "Tiêu đề đề thi", "Tạo đề". Tab Nội dung của đề có khối "Đề thi
  thử (HSK · IELTS · TOEIC…)" (giờ riêng từng phần, không quay lại phần đã nộp), hai công tắc "Cho thi thử" và
  "Cho luyện đề", bảng Phần / Kỹ năng / Giờ (phút) / Số câu, "Bảng quy đổi điểm (tuỳ chọn)", và "Phát audio"
  ("Nghe tự do", "Giới hạn số lần", "Nghe 1 lần"). **Gắn đề vào đúng bài:** trong bài bấm "+ Thêm hoạt động/tài nguyên" → **"Đề thi"**, chọn một đề thi thử của khoá (hiện tên, số phần, số phút, Nháp/Đã xuất bản) và có thể đặt tiêu đề khối; hàng khối có "Sửa đề" (mở trang soạn đề) và nút sửa để đổi đề, xoá khối không xoá đề. Học viên thấy ngay trong bài thẻ Thi thử / Luyện đề giống trang khoá (đề nháp, lưu trữ hoặc tắt cả hai công tắc thì học viên không thấy; "Xem như học viên" thấy nhãn lý do). Học viên thấy khối "Thi thử" ở trang khoá (mỗi đề có nút "Thi thử" và "Luyện đề", tuỳ hai công tắc trên); từ 10/11/2026 khối này đổi tên từ "Luyện thi".
- **Góp ý bài viết / bài nói bằng AI:** học viên bấm "Nhận góp ý bài viết" / "Nhận góp ý bài nói" (khoá phải bật
  chế độ ngoại ngữ; điều kiện đầy đủ chưa kiểm chứng). Ở cửa sổ chấm bài nộp, giảng viên thấy "Góp ý bài viết
  do AI tạo" / "Góp ý bài nói do AI tạo", sửa từng mục, ghi "Ghi chú cho học viên (không bắt buộc)", rồi
  **"Duyệt"** hoặc "Từ chối". Học viên thấy "Chưa được giảng viên duyệt" cho tới khi duyệt, rồi "Giảng viên đã
  duyệt".
- *Không còn:* khoá mẫu ngoại ngữ trên trang tạo khoá (đã gỡ 2026-10-10). Không hứa chấm phát âm tự động, không
  hiện số điểm hay % cho học viên ở hồ sơ 4 kỹ năng hay góp ý AI.

## 13. Vấn đáp AI (mới)

Cần quyền `ai_oral.access`. Menu → "Phòng vấn đáp" (`/instructor/oral-exams`, "Phòng vấn đáp AI").
1. Bấm "Tạo đề vấn đáp mới" (`/instructor/oral-exams/new`; giao diện không có nút nào tên "Soạn đề vấn đáp"). Chọn "Khoá
   học (tuỳ chọn)", mặc định "Không gắn khoá học (đề độc lập)" (vào bằng mã).
2. Biểu mẫu: "Tiêu đề"; "Trả lời bằng" (Gõ văn bản / Giọng nói); "Ngôn ngữ hỏi-đáp" (Tiếng Việt / English /
   Tiếng Trung, **không đổi được sau khi tạo**); "Hướng dẫn phong cách hỏi cho AI giám khảo"; "Mô tả — hiện cho
   học viên trong phòng vấn đáp"; "Có pha khởi động trước khi hỏi"; "Cách AI phản hồi trong buổi" (Thi — trung
   lập / Luyện — nhận xét ngắn); "Có 'Nhìn lại buổi vấn đáp' ở lời kết"; "Số lượt vấn đáp" (1 lượt / nhiều lượt,
   "Số lượt tối đa mỗi sinh viên", điểm tính lượt cao nhất). Thời lượng **không còn ở biểu mẫu** (nhập lúc mở
   buổi). Bấm "Lưu và tiếp tục".
3. Đề có tab "Tổng quan" / "Tài liệu" / "Tổ chức thi" (không có tab Nội dung). Tab **"Tài liệu"**: "Tải file
   lên" (mở khung nhỏ: "Tiêu đề", chọn tệp PDF/.docx/.txt/.md tối đa 20 MB, rồi **phải bấm "Tải lên"** trong khung)
   hoặc "Nhập danh sách chủ đề" (khung "Tiêu đề" + "Nội dung", bấm "Lưu"). Nút "Tiếp tục" cuối tab chỉ chuyển sang
   tab "Tổ chức thi", không lưu tệp đang chọn dở (chưa bấm "Tải lên" thì vẫn báo chưa có tài liệu); cần ít nhất 1 tài liệu trước khi mở;
   trạng thái "Đã nhúng" / "Nhúng ngay"; mở buổi rồi thì khoá, không sửa tài liệu. Tuỳ chọn "Chủ đề giao cho
   từng sinh viên" (chia đều chủ đề).
4. **Rubric:** không còn tải lên như tài liệu. Nhập ở trang **"Chấm vấn đáp"** → dòng "Rubric chấm điểm:" với
   "Nhập rubric" / "Sửa rubric" → ô "Rubric chấm điểm (tuỳ chọn)" → "Lưu rubric". AI dùng khi đề xuất điểm; rubric
   chỉ ảnh hưởng cách chấm từ lúc nhập trở đi. Nhập xong, bấm "Chấm lại bằng AI" ở từng lượt để lấy đề xuất mới.
5. Tab **"Tổ chức thi"**: "Tổ chức buổi vấn đáp" — "Thời lượng mỗi lượt thi" (phút), "Mở buổi vấn đáp" (tự xuất
   bản đề nếu còn nháp; "Mở lại buổi vấn đáp"), "Đóng buổi", "Lưu thời lượng", "Mã tham gia" + link + mã QR. Học
   viên đã ghi danh tự vào từ trang khoá (mục Đề thi); học viên khác nhập mã.
6. Nút đầu trang đề: "Thử vấn đáp" (thử, không tạo lượt), "Live", "Chấm bài" (khi đã có lượt). Chấm: "Chấm bằng
   AI" / "Chấm lại bằng AI" từng lượt, "Điểm của bạn" (/100), "Ghi chú cho sinh viên (tuỳ chọn)", "Chốt điểm" /
   "Lưu điểm mới"; điểm luôn do giảng viên duyệt; có "Xuất điểm (Excel)" (có cột "Mã sinh viên" do sinh viên tự khai ở
   Cài đặt, trống nếu chưa khai). Cả đề: dưới khung rubric có khung **"✨ Gợi ý điểm vấn đáp bằng AI cho cả đề"**, nút
   **"Gợi ý điểm bằng AI cho n lượt chưa chấm"** mở hộp xác nhận (số lượt, ước lượng token, số dư ví, ô tích "Chạy lại cả
   lượt đã có đề xuất (tốn thêm token)", "Bắt đầu (n lượt)", "Huỷ"); chạy nền, có thanh tiến độ và "Dừng". Khi mọi lượt đã có đề xuất mà
   vừa sửa rubric, khung vẫn hiện nút **"Chấm lại n lượt đã có đề xuất (sau khi sửa rubric)"** (tự tích ô "Chạy lại cả lượt đã có
   đề xuất"); lượt đã chốt điểm không bị chạy lại ở đây, muốn chấm lại phải mở lượt, "Sửa điểm" rồi "Chấm bằng AI". AI chỉ lưu
   đề xuất, không chốt điểm. Danh sách lượt có ô tích "Chỉ lượt có đề xuất AI" và nút **"Chốt theo đề xuất AI cho n lượt"**
   (có hỏi xác nhận; ghi điểm thật và nhận xét tóm tắt của AI làm ghi chú sinh viên sẽ đọc). Xuất nội dung phiên: tick ô từng lượt hoặc
   "Chọn tất cả" rồi bấm "Xuất Word" (một người), "Xuất n file Word (.zip)" (nhiều người), không tick ai thì nút là
   "Xuất tất cả file Word (.zip)". File nén có một thư mục chứa file từng người, tên file "Tên học viên - ngày thi -
   Tên đề.docx". Trang chấm từng lượt cũng có "Xuất Word".
   **Cộng giờ khi đang thi** (nút "Live"): trên mỗi thẻ sinh viên "Đang thi" có hàng "Cộng giờ:" với "+2p",
   "+5p", "+10p"; đầu trang có "Cộng giờ cho cả lớp đang thi (n)" với "+2 phút", "+5 phút", "+10 phút". Đều hỏi xác
   nhận, cộng được nhiều lần. Đồng hồ của sinh viên tự tăng trong khoảng 10 giây, không phải tải lại trang, kèm dòng
   "Thầy/cô đã cộng thêm n phút". Lượt đã nộp hoặc hết giờ thì không cộng và không mở lại được; người vào thi sau
   dùng "Thời lượng mỗi lượt thi" của buổi. Nhãn "Thời lượng" trên trang này là thời lượng của buổi.
7. Giọng nói: giảng viên chỉ chọn "Trả lời bằng: Giọng nói"; chọn giọng đọc (NEU TTS) thuộc phần quản trị, giảng
   viên không chỉnh. Giao diện học viên theo ngôn ngữ của đề (vi/en; tiếng Trung dùng giao diện tiếng Việt).

## 14. Limio-Live — slide tương tác (mới)

Menu Limio-Live → "Slide của tôi" (`/instructor/limio-live`): nút **Tạo slide** và **Nhóm mới**; xem
"Theo nhóm" hoặc "Tất cả", lọc "Mọi nhóm"; mỗi thẻ bài có "Sao chép bài giảng", "Chuyển vào nhóm", "Xoá". Nút
Chia sẻ trên thẻ chỉ báo "Chia sẻ bài giảng sắp ra mắt" (chia sẻ thật nằm trong trình sửa).

**Ba đường tạo bài giảng**
- **Trang "Tạo slide tương tác"** (`/instructor/limio-live/from-document`): câu dẫn "Limio có thể hỗ trợ thầy/cô soạn bài
  giảng tương tác chỉ từ một ý tưởng…" (có tài liệu tham khảo thì đính kèm; có sẵn PowerPoint thì Limio soạn lại kèm nội
  dung tương tác) và **một ô mô tả** (tối đa 2.000 ký tự): nêu chủ đề,
  người học, mục tiêu, điều cần nhấn mạnh. Nút **"Đính kèm tài liệu"** kèm chữ "(không bắt buộc)" (đã có tệp thì thành "Đổi tài liệu"; cạnh nút ghi giới hạn định dạng và dung lượng); kéo
  thả tệp vào ô cũng được. **Mỗi bài chỉ một tài liệu**: Word .docx, PDF, .txt, .md tối đa 10 MB, hoặc PowerPoint
  .pptx tối đa 50 MB; tệp mới thay tệp cũ, kèm dòng báo. Dán đoạn dài hơn 2.000 ký tự vào ô (khi chưa có tệp) thì
  đoạn đó thành tài liệu "Văn bản dán" (có nút "Đưa lại vào ô mô tả"). Dòng nhắc dưới ô nói AI sẽ làm gì:
  - Không tài liệu: AI soạn từ kiến thức chung theo mô tả (cần ít nhất 15 ký tự); có công tắc **"Tìm thêm nguồn
    trên internet"** (chỉ hiện khi quản trị đã cấu hình dịch vụ tìm kiếm; bật thì số liệu và trích dẫn chỉ dùng khi
    có trong trang đã đọc, kèm nguồn ở chân slide và slide cuối liệt kê trang đã đọc). Có 4 nút "Ví dụ mẫu". Bài
    từ mô tả luôn kèm lời nhắc "Nội dung do AI viết từ kiến thức chung… thầy/cô cần kiểm tra trước khi dạy".
  - Có tài liệu: AI bám sát tài liệu và làm theo mô tả (mô tả lúc này là yêu cầu của thầy/cô, không bắt buộc).
  - Tài liệu là PowerPoint: nút thành **"Nhập PowerPoint"**, mở trang nhập với tệp đã đọc sẵn, mô tả mang theo.
  Chọn **Thời lượng** 15 phút (9–12 slide), 30 phút (16–20), 45 phút (22–28) hoặc **90 phút** (42–50), bấm
  **"Soạn dàn ý"** (20–90 giây) → sang trang Dàn ý. Liên kết phụ "Soạn thủ công" mở hộp "Tạo bài giảng" (ô "Tên bài
  giảng", "Nhóm (tuỳ chọn)").
- **Tương tác ở mọi cách tạo:** bài có ít nhất 5 slide tương tác thuộc ít nhất 3 loại (90 phút: ít nhất 10, 4
  loại); bảng trắng tối đa 1. AI soạn thiếu thì hệ thống tự gọi AI bổ sung; không bổ sung được thì dàn ý có cảnh
  báo "Chưa bổ sung được slide tương tác tự động…". Dưới dàn ý có nhắc "Bài nên có ít nhất 5 slide tương tác (hiện
  có n)" khi thầy/cô xoá bớt, và nhắc khi quá nửa slide nội dung là Chữ và hình.
- **Từ PowerPoint** (`/instructor/limio-live/from-pptx`, "Tạo slide từ PowerPoint"), 4 bước: "Tải file"
  (chỉ .pptx, tối đa 50 MB; .ppt cũ hoặc file có mật khẩu báo lỗi; Google Slides/Keynote tải về .pptx; hình
  tính vào dung lượng lưu trữ; trang báo số slide, ghi chú giảng, hình, bảng, biểu đồ và phần chỉ lấy được
  chữ; chọn "Thời lượng buổi giảng") → "Chọn cách chuyển" (thẻ **"Giữ ý, làm đẹp lại"** — mặc định, AI chỉ viết thêm các slide tương tác (tốn ít lượt), mỗi slide gốc
  thành một slide Limio, giữ nguyên chữ và hình; hoặc **"Soạn lại mạch"** — AI dựng dàn ý theo mạch Mục
  tiêu, Hook, các phần có bìa phần, Tổng kết, ghi chú giảng gốc giữ nguyên chữ, tốn token) → "Đối chiếu"
  (hai cột "Slide gốc" / "Dàn ý mới", slide gốc chưa có trong dàn ý có nút "Thêm lại vào dàn ý") → "Sửa dàn
  ý và tạo slide".

**Trang Dàn ý** (`/instructor/limio-live/<id>/outline`, "Dàn ý bài giảng"): các phần Bìa, Mục tiêu, Mục lục, Dẫn
dắt vào bài, Nội dung, Tổng kết; mỗi slide là một thẻ có "Sửa" và nút xoá (xoá xong có "Hoàn tác"); kéo ⋮⋮ đổi
thứ tự; "Đổi tên", "+ Thêm slide vào phần này", "Thêm phần nội dung". Cửa sổ sửa slide chọn **Loại slide** (Dán
Note, Draw-it, Whiteboard / Nội dung / Trắc nghiệm, Vote, Word Cloud), **Bố cục**, tiêu đề và Ý chính. Cột phải:
số slide, "Buổi giảng", hộp **"Chỉnh dàn ý bằng AI"** (chỉ có ở bài do AI soạn, không có ở bài PowerPoint giữ nguyên slide
gốc), "Giao diện" (+ "Gợi ý giao diện khác"), "Mạch bài", các cảnh báo (chỉ nhắc, không chặn). Hộp "Chỉnh dàn ý bằng AI": ô
nhập lời dặn (5–1.000 ký tự), bốn gợi ý điền sẵn ("Rút ngắn lại", "Thêm ví dụ thực tế", "Bớt lý thuyết, thêm hoạt động",
"Dễ hiểu hơn cho người mới"), nút **"Chỉnh dàn ý"** (hoặc Ctrl/Cmd+Enter) và dòng chữ **"Soạn lại từ đầu"** (hỏi xác nhận,
bỏ dàn ý hiện tại, soạn lại từ tài liệu nguồn). Xong có thanh "Đã chỉnh theo: …" với **"Quay lại bản trước"** (không tự
biến mất). AI chỉnh dàn ý không tự thêm slide tương tác và không viết lại slide đã tạo; bài đã có slide thì bấm "Cập nhật slide
theo dàn ý". Mỗi lần dùng tốn token AI (có ghi ước tính dưới nút). Sửa tay vẫn tự lưu, không tốn lượt AI. Thanh dính đáy: nút **"Tạo N slide"** (kèm "Dự kiến dùng khoảng X token AI",
"Đang tạo slide k trên N", xong có "Mở bài giảng để xem và chỉnh slide"; bài PowerPoint ở cách "Giữ ý" dựng
thẳng không dùng AI). Bài đã có slide thì nút thành **"Cập nhật slide theo dàn ý"** (viết lại slide chưa sửa,
thêm slide mới, xoá slide thừa, giữ slide giảng viên đã sửa; có hộp xác nhận). Đường quay lại trang Dàn ý từ
trình sửa: chưa kiểm chứng.

**Trình sửa slide** (`/instructor/limio-live/<id>`, "Soạn bài giảng")
- **Bố cục:** Bìa, Tiêu đề mục, Chữ và hình, Danh sách (tối đa 12 dòng, có ý con), Nhóm (chỉ slide từ
  PowerPoint), Ba thẻ, So sánh hai cột, Các bước, Số liệu, Trích dẫn, Tóm tắt, Bảng, Biểu đồ (Cột dọc, Thanh
  ngang, Đường, Tròn, Vành khuyên). Đổi bố cục giữ nguyên chữ.
- **Cột trái** là danh sách slide kéo thả; nút **"Thêm slide"** mở hộp "Chọn loại slide" (Tương tác: Trắc
  nghiệm, Vote, Word Cloud, Dán Note, Draw-it, Whiteboard · Trình bày: Văn bản, Markdown, Video, Trang web, HTML
  tự tải lên · Nhập: **PDF** mỗi trang một slide, tối đa 30 trang, 10 MB; **Từ khoá học**). Rê vào khe giữa hai
  slide thì hiện nút **[+]** để chèn đúng chỗ. Mỗi slide có nút ẩn khỏi lúc trình chiếu và nút xoá.
- **Sửa một slide:** bấm slide hoặc "Sửa" → cửa sổ có xem trước lớn và hai tab **Nội dung** / **Nhờ AI**, nút
  Slide trước/sau, **"Xong"**. Slide dài có nút "Tách thành hai slide". Slide Bìa có 4 ô (Tên đơn vị, Tên bài
  học, Phụ đề, Người trình bày) và **Kiểu bìa** (10 kiểu).
- **Nhờ AI** (chat theo từng slide, không lưu khi đóng): chọn nhanh "Viết ngắn hơn", "Thêm ví dụ", "Dễ hiểu
  hơn", "Đổi thành quiz", "Viết lại từ dàn ý"; ô "Hỏi hoặc nhờ AI sửa slide này..."; AI đề xuất sửa thì hiện
  khung "Đề xuất của AI" với "Bỏ" và **"Áp dụng"**.
- **Ảnh riêng ở ô hình** (bố cục Chữ và hình): mục "Hình ở ô hình" → "Đổi" → "Ảnh của thầy/cô" ("Tải ảnh từ
  máy" hoặc "Dán địa chỉ ảnh"; kéo thả hoặc Ctrl+V; PNG/JPG/WebP/GIF tối đa 10 MB; mô tả ảnh, nguồn ảnh, "Hiện
  trọn ảnh", "Bỏ ảnh"); dưới là "Hình minh hoạ" (5 nhóm chủ đề) và "Hoa văn". Ảnh riêng thắng hình minh hoạ.
  Slide hình chụp biểu đồ có **"Vẽ lại thành biểu đồ"** (AI đọc số, giảng viên đối chiếu rồi mới thay; "Trả lại
  hình").
- **Cột phải "Cài đặt slide":** Timer, **Note** (ghi chú giảng, chỉ hiện cho diễn giả ở presenter view); slide
  bảng cộng tác có thêm Tiêu đề bảng, "Đăng theo nhóm (grid)", "Xem ghi chú của nhau"/"Xem hình của nhau", "Chặn
  dán (chống copy)". Mục **Phiên bản** ("Xem và hoàn tác", "Khôi phục phiên bản này"). Tự lưu; "Chưa lưu · Lưu
  ngay", Ctrl/Cmd+S.

**Giao diện và thương hiệu:** nút **Giao diện** có 18 giao diện trong 4 nhóm — Cơ bản (Trắng, Kem, Limio, Giấy
ấm), Màu pastel (Bạc hà, Trời, Hồng phấn, Oải hương, Đào, Biển), Đơn sắc (Mono xám, lam, lục, đen), Nền tối
(Đêm xanh, Rừng đêm, Mận, Mực; nền tối chỉ áp cho slide bố cục) — "Hoa văn của cả bài" (Tự động, Chọn một,
Không dùng), **"Khung hình"** (Tự động theo hoa văn, Bo góc, Tròn, Vòm, Lục giác, Hình giọt, Lá, Khung lệch) cho ô hình
của mọi slide Chữ và hình. Hộp Sửa slide của bố cục Chữ và hình có **"Kiểu trình bày"** ("Tự động" xen kẽ; "Hình bên
phải", "Hình bên trái", "Hình tràn nửa slide", "Hình trên, ý dưới", "Hình nền, khối chữ phủ" — hai kiểu này cần ảnh
thật —, "Hình nhỏ có chú thích") và **"Khung hình"** riêng của slide ("Theo bài" hoặc một khung). Menu Giao diện còn có **"Ngôn ngữ của slide"** (Tiếng Việt, Tiếng Anh, Tiếng Trung, Tiếng Nhật, Tiếng Hàn, Tiếng Pháp, Tiếng
Đức, "Tự nhận lại theo nội dung"; bài mới tự nhận theo tài liệu hoặc mô tả, mô tả ghi rõ "bằng tiếng Anh" thì theo đó).
AI viết slide mới và các chữ tự thêm trên slide ("(tiếp)", "Nguồn tham khảo", "Nguồn ảnh"…) theo ngôn ngữ này; đổi
ngôn ngữ không dịch các slide đã có. Hỏi đáp "Nhờ AI" vẫn trả lời giảng viên bằng tiếng Việt. Hộp **Thương hiệu của bài giảng**: "Của <tên trường>" (chỉ khi trường có bộ thương hiệu), "Riêng
cho bài này" (logo PNG/JPG/WebP ≤ 5 MB; vị trí 4 góc; cỡ Nhỏ/Vừa/Lớn; chỗ hiện Mọi slide/Trừ bìa/Bìa và tóm
tắt; bảng màu 3 ô Màu chính/Màu phụ/Màu nhấn, "Gợi ý màu từ logo"; nền Theo giao diện/Sáng xuyệt tông/Tối xuyệt
tông; "Gỡ toàn bộ thương hiệu"), hoặc "Không dùng". Cấp trường do quản trị trường đặt (mục 10).

**Tương tác và trình chiếu**
- Nút **Trình chiếu** (toàn màn hình từ slide 1) có mũi tên mở "Từ đầu", "Từ slide này", **"Presenter view"**
  (xem trước, ghi chú Note, đồng hồ, thu phóng; máy có màn hình mở rộng và đã cấp quyền "Quản lý cửa sổ" thì màn
  chiếu tự lên màn hình thứ hai ở chế độ toàn màn hình, nếu không thì mở cửa sổ riêng). Phím tắt F, +, −, 0, Q.
  - Máy đang nối màn hình mở rộng mà chưa cấp quyền: dưới mục Presenter view có dòng xin quyền với nút **"Cho phép"**
    (bấm thì trình duyệt hỏi một lần). Quyền đã bị chặn thì dòng đó chỉ cách bật lại trong cài đặt trang web.
    Chỉ Chrome và Edge có tính năng này; Safari, Firefox và chế độ nhân bản màn hình vẫn mở cửa sổ riêng.
- **Mỗi trang tương tác có mã QR và mã tham gia riêng**; nút "Hiện QR trên màn chiếu" (phím Q); chuyển trang thì
  mã trang trước báo đã đóng. Học viên tham gia **Ẩn danh** (quét QR) hoặc **Đăng nhập** (mỗi tài khoản một
  lần mỗi câu). Trắc nghiệm có "Đóng câu hỏi" để lộ đáp án.
- Nút **Kết thúc** → "Kết thúc buổi trình chiếu?": "Kết thúc, giữ phiên" / "Lưu phiên và reset mã mới" / "Xoá
  kết quả phiên này và tạo phiên tương tác mới" (xác nhận hai bước, không khôi phục được).
- **Lịch sử** (`/instructor/limio-live/<id>/history`): các phiên "Phiên hiện tại", "Phiên hiện tại · tạm dừng",
  "Đã lưu", kèm số slide tương tác và lượt phản hồi; bấm vào xem kết quả từng slide (phiếu Vote/Trắc nghiệm, cụm
  từ Word Cloud, ghi chú Dán Note, "Mở bảng trắng →"). Slide sửa sau buổi dạy có cảnh báo; riêng Trắc nghiệm thì
  đáp án đúng của buổi đó không còn hiển thị.
- **Chia sẻ** (nút trên trình sửa, sau khi bật thành "Đang chia sẻ"): "Bật link chia sẻ", "Sao chép", "Mở thử",
  "Tạo link mới" (link cũ chết ngay), "Tắt chia sẻ". Link `/bai-giang/<mã>` ai có link cũng xem được, không cần
  đăng nhập, có **"Tải PDF"** (mỗi slide một trang 16:9); không hiện ghi chú giảng, đáp án trắc nghiệm và slide
  đã ẩn; không cho công cụ tìm kiếm lập chỉ mục.
- **Đồng giảng viên** (nút trên trình sửa, cạnh "Chia sẻ"): hộp liệt kê chủ bài và các đồng giảng viên. Chủ bài nhập
  **email** của người đã có tài khoản Limio và được dùng Limio-Live rồi bấm "Thêm" (không gửi thư mời; email chưa có
  tài khoản thì báo lỗi), bấm "Gỡ" để bỏ một người. Đồng giảng viên soạn slide, nhờ AI chỉnh, trình chiếu và xem kết
  quả các lượt chiếu do chính mình điều hành; không xoá bài, không bật link chia sẻ, không đổi nhóm, không thêm người
  khác (nút "Chia sẻ" không hiện với họ) và có nút "Rời bài giảng này". Bài được chia sẻ nằm ở mục **"Được chia sẻ
  với tôi"** dưới danh sách trong "Slide của tôi", kèm tên chủ bài.

## 15. Hoạt động nhanh (`/instructor/teaching-tools`, mới nhãn "Hoạt động nhanh")

Công cụ dùng ngay tại lớp, khác bài giảng soạn sẵn. Menu Limio-Live → "Hoạt động nhanh": **Vote**, **Word
Cloud**, **Padlet**, **Draw-it**, **Whiteboard** (mở bằng `?tool=…`; vào trang chưa chọn gì thì tự mở Vote);
nhóm "Điều hành lớp học": Đếm ngược, Gọi tên, Phân nhóm, Gameshow. Mỗi công cụ có biểu mẫu tạo ("Tạo Vote" →
"Bắt đầu Poll"; "Tạo Word Cloud" → "Bắt đầu Word Cloud"; "Tạo bảng mới" → "Tạo Bảng"; "Tạo phiên Draw-it" → "Tạo
phiên vẽ"; "Tạo bảng vẽ mới" → "Tạo Whiteboard") và danh sách "… đã tạo trước đây". Danh sách có ô "Tìm theo nội
dung hoặc mã", lọc thời gian (Mọi lúc, Hôm nay, 7 ngày qua, 30 ngày qua), lọc phản hồi (không có ở
Whiteboard), nút **Chọn** → "Chọn tất cả"/"Bỏ chọn", **Xoá** nhiều phiên, **"Dọn <loại> trống"**. **Thùng rác**
("Thùng rác (N)"): xoá chỉ chuyển vào thùng rác, giữ 30 ngày rồi tự xoá vĩnh viễn; có "Khôi phục", "Xoá vĩnh
viễn", "Dọn sạch thùng rác", "← Danh sách"; sau khi xoá có "Hoàn tác" khoảng 6 giây. Phiên đang mở khi xoá có
cảnh báo học viên bị ngắt.

**Cách hiện Word Cloud trên màn hình:** trong công cụ Word Cloud, trên khung kết quả có 4 nút chọn kiểu xem:
**"Thẻ màu"** (mặc định), **"Đám mây chữ"**, **"Bong bóng"**, **"Thanh xếp hạng"** (top 8 kèm số lượt). Kiểu chọn
được nhớ theo trình duyệt của thầy/cô. Với slide Word Cloud trong bài giảng, hộp sửa slide có dòng **"Cách hiện
trên màn chiếu"** với 4 kiểu đó, lưu theo từng slide, và khung xem trước dùng từ mẫu.

**Gameshow — phiên đã chơi** (`/instructor/gameshow/sessions`). Trang "Tạo Gameshow" có nút **"Phiên đã chơi"** ở góc
phải: danh sách các phiên mình đã tổ chức, mới nhất trước (phiên chưa bấm bắt đầu không hiện; phiên bỏ dở có nhãn
"Chưa kết thúc"). Bấm một phiên để xem **"Xếp hạng"** đủ mọi người chơi, **"Xếp hạng đội"** nếu chơi theo đội, và
**"Từng câu"** (số người chọn mỗi phương án, tỉ lệ đúng trên số người có trả lời; hai nút **"Theo thứ tự"** và
**"Sai nhiều nhất"** để đổi cách sắp xếp, câu có tỉ lệ đúng thấp nhất lên đầu; mỗi câu có nút **"Chiếu câu này"** mở riêng câu đó toàn màn hình để chữa bài, bấm
**"Hiện đáp án"** mới hiện đáp án đúng và số người chọn, mũi tên trái/phải để sang câu khác, Esc để đóng); nút **"Xuất Excel"** tải kết quả
gồm cả phương án từng người đã chọn. Màn host khi kết thúc có nút **"Xem kết quả chi tiết"** dẫn thẳng tới trang này.
Chỉ người tạo phiên xem được; chưa xoá được phiên đã chơi.

**Gameshow — phóng to mã QR.** Ở phòng chờ, bấm vào mã QR (dòng nhắc "Bấm mã QR để phóng to") để chiếu mã cỡ lớn kèm mã
phòng và đường link cho cả hội trường quét; bấm ra ngoài, nút đóng hoặc Esc để thu lại. Dùng được cả khi đang toàn màn
hình.

**Gameshow — toàn màn hình.** Màn host có nút tròn cạnh nút loa (nhãn "Toàn màn hình" / "Thoát toàn màn hình"),
bấm để phóng sân chơi kín màn chiếu; bấm lại hoặc nhấn Esc để thoát. Trình duyệt không hỗ trợ (như Safari trên
iPhone) thì không hiện nút.

**Gameshow — nhạc trên màn chiếu.** Màn host có nút loa tròn cạnh "Kết thúc sớm" (nhãn "Tắt nhạc" / "Bật nhạc").
Nhạc chỉ phát ở màn host, không phát trên máy học viên: sảnh chờ nhạc vui kèm tiếng bong khi có người vào; đang
trả lời nhạc căng, 5 giây cuối nhịp dồn gấp; lộ đáp án có tiếng chuông; kết thúc có kèn mừng. Trình duyệt chặn tự
phát tiếng nên lần đầu có thể phải bấm một lần vào trang (nút loa nhấp nháy khi đang chờ). Lựa chọn tắt/bật được
nhớ trên máy đó. Chưa có chọn bài nhạc hay chỉnh âm lượng riêng — dùng nút âm lượng của máy chiếu/loa.

## 16. Đấu trường (phía giảng viên, mới)

Menu "Đấu trường của tôi". Tab: Thông tin cơ bản · Nhiệm vụ · Đăng ký · Giám khảo · Giải thưởng · Bảng xếp
hạng (giao diện dùng "nhiệm vụ", không dùng "mission"). Đây là nơi duy nhất giảng viên tự đặt điểm XP.
- Form nhiệm vụ 3 bước, nút "Tạo nhiệm vụ", 5 kiểu: "Làm bài kiểm tra", "Nộp bài, bạn chấm", "Nộp bài, bạn
  học chấm chéo", "Nộp liên kết hoặc tệp", "Tự tính theo việc học trong khoá".
- **Tiêu chí chấm** (bảng có cấu trúc) chỉ có khi chọn "chấm chéo", mở bằng "Tuỳ chỉnh cách chấm chéo": "Tên
  tiêu chí", "Thang 1 đến 5" hoặc "Đạt / Chưa đạt", "Mức quan trọng" (Bình thường / Cao / Rất cao), "Thêm tiêu
  chí". Chấm chéo **bắt buộc có tiêu chí**.
- Ô tích **"Cho nộp muộn"** (kiểu kiểm tra, nộp liên kết/tệp, chấm chéo, và "bạn chấm" khi nộp theo đội); bài
  nộp muộn có nhãn "Nộp muộn". Giảng viên đổi tên đội ở tab "Đăng ký" (bút chì, Enter lưu, Esc huỷ). Trang bài
  nộp của nhiệm vụ có "Xem bài" (khung xem trước có "Trước/Sau", phím ←/→); nhiệm vụ "bạn chấm" có "Chấm bài"
  với "Đạt" / "Chưa đạt", chấm xong tự sang bài kế.

## 17. Lily, trợ lý ảo của giảng viên (mới, `components/TeacherAssistant.tsx`, `components/assistant/`)

**Lily là trợ lý ảo của thầy/cô trên Limio, xưng "em" và gọi giảng viên là "thầy/cô"** (Limio là tên hệ thống, Lily là tên trợ lý), biểu tượng lát dưa hấu **màu hồng**. Khác với **Trợ giảng AI** (nút tròn nổi xanh, biểu tượng robot, chỉ ở trang bài học của học viên đã ghi danh, gợi ý từng bước không đưa thẳng đáp án; không hiện ở chế độ xem trước). Hai trợ lý không dùng chung cuộc trò chuyện.
- **Trang chủ giảng viên:** không có ô chat riêng; ô tìm kiếm lớn ở giữa trang có nút "Hỏi Lily" và dòng "Hỏi Lily: “…”" cuối danh sách gợi ý để chuyển câu đang gõ cho Lily (mở ngăn kéo chat). Hỏi Lily cũng dùng được bằng nút nổi như ở mọi trang.
- **Nút nổi ở mọi trang giảng viên (trừ trang chủ):** hình viên thuốc màu hồng "Hỏi Lily" ở góc dưới bên phải (trên điện thoại chỉ có biểu tượng); bấm mở ngăn kéo chat. **Ở trang chủ nút nổi được ẩn**: lối vào Lily là nút "Hỏi Lily" cùng kiểu (viên thuốc hồng, lát dưa hấu) nằm trong ô tìm kiếm; bấm nút, hoặc gõ câu rồi Enter, thì ngăn kéo chat mở ra và câu hỏi nằm trong đó (lịch sử chat vẫn chung một cuộc trò chuyện với các trang khác).
- **Cuộc trò chuyện liền mạch:** nút nổi ở mọi trang dùng chung một cuộc trò chuyện, được giữ trong phiên làm việc của trình duyệt (theo tài khoản; đóng tab hoặc "Cuộc trò chuyện mới" thì xoá). Liên kết Lily đưa mở trong cùng tab; trên máy tính khung chat ở yên khi sang trang khác (thầy/cô vừa làm theo hướng dẫn vừa xem chat); trên điện thoại khung là tấm trượt từ đáy nên tự thu lại khi sang trang khác, thầy/cô bấm "Hỏi Lily" là thấy lại đúng đoạn chat (nút có chấm hồng khi có câu trả lời mới).
- **Câu hỏi đề xuất khi mở Lily:** ngăn kéo mới mở (chưa có tin nào) hiện lời chào của Lily và "Thầy/cô có thể hỏi em, ví dụ:" kèm tối đa 4 câu bấm là hỏi ngay. Câu đổi theo trang đang đứng (vd ở "Tổ chức thi" gợi ý về link thi nhanh), ở trang chung có thêm câu mở khoá giảng viên vừa chỉnh gần nhất (dạng `Mở khoá học "<tên khoá>"`), và câu cuối luôn là "Hôm nay tôi nên làm gì trước?".
- **Trong ngăn kéo:** hội thoại và ô nhập nằm chung một khung; chỉ báo "Em đang soạn câu trả lời…"; chữ hiện dần; liên kết chữ dẫn thẳng vào tính năng (kể cả đúng khoá của giảng viên); nút "Cuộc trò chuyện mới". **Trên máy tính khung chat kéo thả được**: nắm thanh tiêu đề ("Trợ lý Lily") kéo tới bất cứ đâu trên màn hình (vị trí được nhớ trong phiên; nhấp đúp thanh tiêu đề để đưa về góc dưới phải). Khung thu về nút nổi khi bấm nút X ("Thu nhỏ trợ lý") hoặc bấm vào **chỗ trống** của khung (không phải nút, ô nhập, chữ hay liên kết; bấm lên thanh tiêu đề không thu); bấm ra ngoài khung hay nhấn Esc thì khung không thu (trên điện thoại thì có). Mỗi câu hỏi trừ hạn mức Token AI.
- Lily chỉ chọn điểm đến trong danh mục cố định, chỉ trả lời nghiệp vụ Limio, không tiết lộ kỹ thuật, và trả lời cách dùng theo kho `teacherAssistantGuide.ts` (lấy từ tệp này).

## 18. Mã kích hoạt và "Báo cáo nhà xuất bản" (mới 2026-11-16, `instructor/courses/[id]/AccessCodesPanel.tsx`, `app/bao-cao/`)

- **Khối "Mã kích hoạt"** nằm ở tab Tổng quan của khoá, **chỉ hiện khi khoá có giá lớn hơn 0** và mở cho mọi người tự đăng ký. Nút "Tạo lô" tạo một lô mã cho một đợt in; mỗi lô có nút "Xuất CSV mã chưa dùng" và "Thu hồi cả lô"; ô "Tra cứu một mã: XXXX-XXXX-XXXX" để tra một mã.
- Cạnh tiêu đề khối có liên kết **"Xem báo cáo phát hành và doanh thu"**, mở trang Báo cáo nhà xuất bản của đúng khoá đó.
- **Trang "Báo cáo nhà xuất bản"** (`/bao-cao`): chỉ đọc, gồm bốn phần: **Phát hành** (mã đã kích hoạt theo lô và theo tuần), **Doanh thu** (đơn mua trực tiếp theo tháng, theo gói, có nút "Xuất CSV đối soát"), **Người học** (số người, nguồn ghi danh, không kèm tên) và **Học liệu** (mức nắm vững theo bài, câu hỏi bị sai nhiều, tỉ lệ mở bài nên xem lại). Nhóm dưới 10 người không hiện tỉ lệ. Chọn khoảng thời gian "30 ngày", "90 ngày" hoặc "Từ đầu".
- **Ai mở được:** giảng viên chủ khoá hoặc đồng giảng viên (chỉ các khoá có bán), quản trị trường và người được cấp quyền xem báo cáo của trường (mọi khoá gắn với trường). Chỉ quản trị viên nền tảng gắn được khoá vào trường, ở trang "Quản lý khoá học" của khu quản trị; giảng viên không tự gắn được. Lối vào: menu tài khoản "Báo cáo nhà xuất bản", và mục cùng tên ở thanh trái của trang quản trị trường.
- **Cấp quyền xem:** quản trị trường vào "Thành viên trường", phần "Người xem báo cáo", nhập email rồi bấm "Cấp quyền xem báo cáo"; nút "Thu quyền" để thu lại. Người được cấp không sửa được khoá, không xem được danh sách học viên.
- **Quản trị nhà xuất bản (tổ chức loại nhà xuất bản):** thanh trái trang quản trị có nhóm "Nhà xuất bản" với ba mục: **"Báo cáo nhà xuất bản"** (cùng báo cáo trên, chỉ các khoá của nhà xuất bản), **"Mã kích hoạt"** (chọn khoá rồi dùng đúng khối mã theo lô như giảng viên: "Tạo lô", xuất CSV, thu hồi) và **"Đơn hàng và hoàn tiền"**. Quản trị nhà xuất bản làm được các việc này cho mọi khoá của nhà mình mà không cần nhờ giảng viên chủ khoá, nhưng **không sửa được nội dung khoá** và **không thấy tên hay email người mua**. Trang đơn hàng chỉ hiện mã đơn, số tiền, cổng thanh toán, ngày trả; ô "Tìm theo mã đơn" tìm theo mã người mua đọc ra. Hệ thống **không chuyển tiền**: thầy/cô hoàn tiền cho người mua ở cổng thanh toán hoặc ngân hàng trước, rồi bấm "Hoàn tiền" ở dòng đơn và "Xác nhận đã hoàn" để đơn đổi sang "Đã hoàn" và quyền học của người mua đóng lại (nếu họ còn đơn hoặc mã kích hoạt khác cho khoá đó thì quyền vẫn giữ). Đơn Stripe hoàn trên Stripe thì tự cập nhật. Mỗi lần xác nhận đều được ghi nhật ký. Trường thường và trung tâm không có nhóm này.

## 19. Gói tài khoản (mới 2026-11-29, `/me/goi`)

- **Lối vào:** menu "Phân tích và Báo cáo" → "Gói tài khoản" (chỉ hiện khi Limio đã bật tầng gói và tài khoản là người giảng dạy; giám thị thuần không có mục này). Cũng mở được từ nút **"Nâng cấp gói"** trong thông báo chạm hạn mức và từ liên kết **"Xem gói"** ở thanh báo sắp hết hạn.
- **Trang "Gói tài khoản"** gồm ba phần: **"Gói đang dùng"** (tên gói, "Gói cá nhân" hoặc "Gói do ... cung cấp", dòng "Dùng đến hết ngày ..." (ngày cuối còn dùng được), và dòng "Gói ... bắt đầu từ ..." nếu đã mua nối tiếp; chưa có gói thì hiện "Miễn phí"); **"Mức đã dùng tháng này"** (thanh đã dùng/hạn mức của "Vấn đáp AI" theo lượt và "Dung lượng" theo MB, kèm liên kết "Xem ở trang Token AI"; gói tổ chức dùng quỹ chung nên có chú thích "(quỹ chung của ...)"); **"So sánh các gói"** (mỗi gói một thẻ: Miễn phí, Pro, Pro+; thẻ gói đang dùng ghi "Đang dùng", chưa có gói nào thì thẻ Miễn phí ghi "Đang dùng"; các hàng hạn mức lấy theo cấu hình hiện hành của Limio nên có thể đổi; gói đang dùng (không phải dùng thử) xếp trên một thẻ thì thẻ đó ghi "Gói hiện tại của thầy/cô đã rộng hơn gói này." nhưng vẫn mua được).
- **Mua và gia hạn:** mỗi thẻ có nút theo kỳ, ghi kèm giá, dạng **"Mua 1 tháng · ..."**, **"Mua 1 năm · ..."**; chỉ gói thầy/cô **tự mua** (còn hạn hoặc sắp bắt đầu) thì nút đổi thành **"Gia hạn 1 tháng · ..."**, **"Gia hạn 1 năm · ..."**; gói đang dùng thử hoặc gói do tổ chức cung cấp vẫn là "Mua". Bấm nút để sang cổng thanh toán SePay, trả xong quay về trang kèm thông báo "Limio đã nhận thanh toán" (gói mới hiện sau vài giây, chưa thấy thì tải lại trang); huỷ giữa chừng thì hiện "Thanh toán chưa hoàn tất" và thử lại được. Khi cổng thanh toán chưa mở, trang ghi "Thanh toán trực tuyến chưa mở. Thầy/cô liên hệ Limio để nâng cấp."; thẻ vẫn ghi giá theo kỳ (dạng "... / 1 tháng") nhưng không có nút mua.
- **Dùng thử:** tài khoản đang trong thời gian dùng thử thấy dòng "Gói mua bây giờ sẽ bắt đầu khi hết dùng thử (dùng thử đến hết ngày ...)": mua trong lúc dùng thử không mất ngày dùng thử, gói trả tiền bắt đầu tính từ ngày hết dùng thử. Gia hạn thì cộng thêm một tháng hoặc một năm tính từ sau ngày hết hạn hiện tại (không mất ngày còn lại); email xác nhận ghi "Gia hạn đến" ngày dùng cuối mới.
- **Chạm hạn mức:** thông báo ghi đã dùng bao nhiêu trên hạn mức (lượt vấn đáp AI tháng này, dung lượng MB, hoặc hạn mức khác của gói). Gói cá nhân thì có nút **"Nâng cấp gói"**; gói do tổ chức cung cấp thì thông báo dặn liên hệ quản trị viên của tổ chức, không có nút.
- **Vấn đáp AI và token** (từ 2026-11-29): mỗi lượt vấn đáp AI của học viên trừ token vào ví Token AI của người tạo đề (đề không ghi người tạo thì chủ khoá), không trừ ví học viên. Ví hết thì học viên chưa bắt đầu được lượt mới và chưa mở được buổi mới; lượt đang làm vẫn chạy tới hết. Ở tab "Tổ chức thi" của đề hiện thanh vàng "Ví token AI của người tạo đề đã hết, ..."; thầy/cô mua thêm ở trang Token AI. Đang dùng thử thì không giới hạn số lượt, chỉ giới hạn bởi token. Dòng dưới "Mức đã dùng tháng này" nhắc điều này.
- **Sắp hết hạn:** trong 30 ngày cuối của gói (tính cả gói cá nhân lẫn gói tổ chức, miễn không còn gói nào nối tiếp), đầu trang hiện thanh vàng "Gói ... của thầy/cô còn n ngày." kèm liên kết **"Xem gói"**; Limio cũng gửi email nhắc vào mốc 14 ngày và 3 ngày trước ngày hết hạn (email ghi "đến hết ngày ..."; gói cá nhân có nút mở trang Gói tài khoản; gói tổ chức ghi tên tổ chức và dặn liên hệ Limio; đang dùng thử thì email nói về thời gian dùng thử, không nói gia hạn). Gia hạn xong thì đến gần ngày hết mới Limio nhắc lại.
- **Chưa có:** tự động gia hạn định kỳ (mỗi kỳ thầy/cô bấm gia hạn); hoàn tiền phần còn lại khi đổi gói; mua gói của tổ chức ở trang này (gói tổ chức do Limio cấp, liên hệ Limio hoặc quản trị viên của tổ chức).

## Không được viết (chưa có hoặc chưa tới tay giảng viên)

- thông báo lớp · kéo thả chương (đổi bằng ô Order) · bảng tiêu chí chấm có cấu trúc cho bài tập / đề thi /
  vấn đáp (chỉ nhiệm vụ Đấu trường chấm chéo có bảng) · cài đặt XP/huy hiệu · "Phân tích" và "Analytics"
  (chỉ nhà nghiên cứu) · trang `/instructor/feedback-generator`, `/feedback-templates`, `/item-analytics`
  (không có lối vào) · "Thư viện mẫu", "Template", "Soạn kịch bản" của Limio-Live (đang phát triển) ·
  khối "Slide bài giảng" trong hộp thêm hoạt động · nhận xét gửi học viên sau buổi · báo cáo sau buổi theo từng học viên (kết quả chỉ ở Lịch sử tương tác) · slide Điền chỗ
  trống/Ghép cặp/Memory/Open-ended (chỉ trong kế hoạch).
- **Đợt thi**, "+ Tạo đợt thi", "Trưởng đợt", tạo nhiều ca trong một đợt — đã gỡ khỏi luồng tổ chức. Giới hạn
  mạng khi vào thi (cài đặt của quản trị trường). Khoá mẫu ngoại ngữ ở trang tạo khoá (đã gỡ). Rubric vấn đáp như
  tài liệu tải lên (nay nhập ở trang chấm). Giọng đọc TTS do giảng viên chọn (thuộc quản trị).
- "AI chấm được ảnh, video, PDF scan hoặc link ngoài" · "AI tự lưu điểm" · "AI đọc toàn bộ bài dài" (giới hạn
  20.000 ký tự). "Nhóm do giảng viên lập" (nhóm do học viên tự lập; giảng viên chỉ sắp xếp, đổi tên). Đếm chờ
  chấm theo nhóm (vẫn đếm theo người). Mục e-portfolio phía giảng viên. Đạt/Chưa đạt cho bài tập chấm điểm số
  (chỉ nhiệm vụ Đấu trường "bạn chấm").
- Lịch kỳ học do quản trị trường đặt (giảng viên chỉ thấy nhãn "Tuần N").
- Chưa kiểm chứng: hiển thị thật của nhãn "Premium/Trial" từng loại tài khoản; trạng thái tab "teams" trong
  trình soạn khoá; đường quay lại trang Dàn ý từ trình sửa Limio-Live; cơ chế học viên xem slide đồng bộ theo
  giảng viên; Thử nghiệm câu hỏi có thật sự mặc định "Không hiện" đáp án; khi nào dòng "N lesson live chưa tag
  skill" hiện ở trang chủ với khoá không bật cá nhân hoá (trang chủ mới không còn dòng này).

## Tài khoản mẫu để chụp ảnh

Giảng viên mẫu (dữ liệu giả, tạo bởi `packages/db/src/seed-demo-instructor.ts`) và quy trình chụp ở
`capture/`. Không chụp bằng tài khoản người thật vì ảnh sẽ công khai. Khi cần dữ liệu (khoá, bài, câu
hỏi, học viên, bài nộp…) thì dựng thêm dữ liệu GIẢ cho đúng tài khoản này.

## Điều chỉnh theo ảnh chụp thật (2026-10-03)

Các điểm dưới đây thay thế những chỗ mô tả từ mã nguồn mà giao diện thật không khớp. Chỗ nào xung đột với các
mục 1–17 ở trên (cập nhật 2026-10-19) thì theo mục ở trên.

- **Tab Nội dung:** tiêu đề "Modules" (kèm "4 modules · 12 bài"), "Xem trước", ô tìm, "Gập hết", "Mở hết".
  Hàng nút của chương (ẩn/hiện, khoá, sửa, xoá) **chỉ hiện khi rê chuột**. Mỗi chương có "+ Thêm lesson"; cuối
  danh sách là nút gạch đứt "+ Thêm module". Dòng bài chỉ bấm vào được, **không có menu "⋮" ở danh sách**.
- **Trang từng bài học** (bấm một dòng bài): "Xem như học viên", bút chì cạnh tên bài (đổi tên), chip "n chủ đề",
  menu "⋮", danh sách "Hoạt động (n)" có tay cầm kéo thả, nút "Mở trình soạn", và "+ Thêm hoạt động/tài nguyên".
  Menu "⋮" có công tắc "Hiện bài này", "Khoá nội dung", "Cho xem thử" và các mục Nhân bản bài, Chuyển lên/xuống,
  Chuyển sang module khác, Xóa bài học. **Không có** hàng nút "Trình chiếu / Sửa / Xóa".
- **Tab Tổng quan** là bản tóm tắt chỉ đọc kèm nút "Sửa". **Giá** và ô **"Công khai"** nằm trong biểu mẫu mở bằng
  nút "Sửa".
- **Quiz trong bài học:** thanh tóm tắt cài đặt luôn hiện; "Cài đặt" mở các ô có hộp chọn (Thời gian làm bài, Số
  lần làm, Hạn mở, Hạn đóng), "Cách tính điểm khi làm nhiều lần", nút Lưu/Hủy và mục thu gọn "Lịch theo lớp".
  Ô chọn quan niệm sai ở đáp án sai hiện **mã** (ví dụ `py.index_from_1`), không hiện tên tiếng Việt.
- **Bài tập:** khối Bài tập trong trang bài học có "Xem bài nộp" và bút chì (sửa). Trang bài nộp có khung
  **"Rubric chấm điểm (không bắt buộc)"** nằm TRÊN bảng "Danh sách". Cửa sổ chấm: "✨ Gợi ý điểm bằng AI",
  "Điểm", "Nhận xét", "✓ Chấm điểm" hoặc "Cập nhật điểm", "Quay lại danh sách".
  Dưới khung rubric có khung **"✨ Gợi ý điểm bằng AI cho cả lớp"** (chỉ hiện khi còn bài chưa chấm hoặc vừa chạy xong một
  lô): nút **"Gợi ý điểm bằng AI cho n bài chưa chấm"** mở hộp xác nhận ghi số bài, ước lượng token cần và số dư ví
  của thầy/cô; ô tích **"Chạy lại cả bài đã có gợi ý (tốn thêm token)"**; nút **"Bắt đầu (n bài)"** và "Huỷ". Ví không đủ
  cho cả lớp thì chỉ chạy phần đầu vừa ví (theo thứ tự nộp). Lô chạy nền (đóng trang vẫn chạy), có thanh tiến độ
  "Đã xong x/n bài" và nút **"Dừng"**. AI **chỉ lưu gợi ý**, không ghi điểm, học viên không thấy. Bảng danh sách có thêm
  cột "Gợi ý AI" (điểm gợi ý, "đã cũ" nếu học viên nộp lại), ô tích "Chỉ bài có gợi ý AI"; mở cửa sổ chấm thì điểm và
  nhận xét được điền sẵn từ gợi ý (chưa lưu). Thanh tím phía trên bảng có **"Chọn tất cả bài có gợi ý"** và nút
  **"Chốt theo gợi ý AI cho n bài"** (có hỏi xác nhận; ghi điểm thật và nhận xét học viên sẽ thấy). Bài nộp theo nhóm:
  chạy một lần cho mỗi nhóm, gợi ý hiện trong cửa sổ chấm nhóm; chưa có chốt hàng loạt cho bài nhóm.
- **Menu bôi đen** ("Viết annotation", "Hỏi AI về đoạn này", "Góp ý đoạn này") chỉ dùng được với người đã ghi danh (và chủ khoá)
  ngoài chế độ xem trước.
- **Học viên** thấy trang khoá có "Lộ trình của bạn" (các bước + nhãn Cần ôn / Nên luyện thêm), "Bảng xếp hạng", "Champions".

## Điều phối lịch (trung tâm)

- Menu LMS (khi bật tính năng trung tâm): mục **"Điều phối lịch"** (`/instructor/dieu-phoi`) cho chủ khoá và đồng giảng viên; quản trị trường mở **"Điều phối lịch"** ở menu quản trị đơn vị (`/org-admin/dieu-phoi`).
- Trang vẽ lịch như bảng phát sóng. Hàng trên của thẻ điều khiển: nút **"Ngày"**, **"Tuần"**, **"Kỳ"**, mũi tên Trước/Sau, ngày đang xem (bấm để chọn ngày khác), nút **"Hôm nay"** (ở "Tuần" và "Kỳ" là **"Tuần này"**), nút làm mới và ba số liệu **"đang học"**, **"sắp tới"**, **"cần chú ý"** (bấm **"cần chú ý"** để chỉ xem các buổi đó). Hàng dưới: **"Nhóm theo"** có **"Trình độ"** (mặc định, mỗi dòng một trình độ như HSK 1, HSK 2), **"Phòng"**, **"Giáo viên"**, **"Lớp"** (ở "Kỳ": **"Trình độ"**, **"Lớp"**, **"Giáo viên"**, **"Khoá"**); ô **"Tìm lớp…"**; nút **"Bộ lọc"** mở bảng nhỏ gồm ô chọn **"Mọi giáo viên"**, **"Mọi lớp"**, hai ô tích **"Ẩn buổi đã huỷ"** và **"Chỉ buổi cần chú ý"**, và nút **"Đủ"** / **"Gọn"** (mật độ, tự bật Gọn khi nhiều lớp chạy song song); ở mức "Ngày" có thêm nút **"Bây giờ"**, **"sáng"**, **"chiều"**, **"tối"** để cuộn tới giờ đó. Vạch hồng là bây giờ, tự chạy. Dải **"Lớp song song"** cho biết số lớp chạy cùng lúc theo từng nửa giờ và giờ cao điểm.
- Mỗi khối là một buổi (Ngày/Tuần) hoặc cả vòng đời một lớp (Kỳ, kèm "Đã dạy 7/24"); biểu tượng cảnh báo là buổi cần chú ý (chưa có giáo viên, giáo viên chưa bắt đầu, vào trễ, dạy thay, chưa điểm danh, trùng phòng, trùng giáo viên). Bấm khối mở ngăn chi tiết với nút **"Mở buổi"** (điểm danh, huỷ, đổi giờ) và **"Xem cả lớp"** (danh sách học viên, chuyên cần, lịch dạy; ở "Kỳ" chỉ có **"Xem cả lớp"**). Lớp chưa có lịch nằm ở khối **"Chưa đặt lịch"** với nút **"Đặt lịch"**. Dưới 1024 px, mức "Ngày" là danh sách dọc theo giờ.

## Lớp và giáo viên (quản trị trường)

- Menu quản trị đơn vị, nhóm **"Người, lớp và thi cử"**: mục **"Lớp và giáo viên"** (`/org-admin/lop-hoc`), mọi trường đều có. Dành cho người điều hành không dạy: dựng lớp và xếp giáo viên mà không cần là chủ khoá.
- Chọn **"Khoá"** ở dãy nút phía trên. Cột **"Lớp của khoá"**: ô **"Tên lớp mới"**, ô chọn **"Giáo viên phụ trách"**, nút **"Thêm lớp"**; mỗi lớp có số học viên, lịch học (hoặc "Chưa đặt lịch"), ô chọn giáo viên phụ trách, nút **"Lịch và học viên"** (mở trang lớp để đặt lịch, điểm danh, chuyển học viên) và biểu tượng xoá (chỉ xoá được lớp không còn học viên). Cột **"Giáo viên của khoá"**: thêm giáo viên bằng email và vai trò, hoặc gỡ (có hộp bàn giao việc đang giao).
- Quản trị trường làm được: tạo, đổi, xoá lớp; đặt lịch, huỷ, đổi giờ, dạy bù; chuyển học viên giữa các lớp; thêm, gỡ giáo viên của khoá. Quản trị trường không sửa được nội dung bài giảng của khoá.

## Tổng quan trung tâm (quản trị trường)

- Menu quản trị đơn vị, nhóm **"Trung tâm"** (chỉ hiện khi quản trị một tổ chức có loại "Trung tâm", cùng với **"Điều phối lịch"** và **"Đối chiếu lịch dạy"**): mục **"Tổng quan trung tâm"** (`/org-admin/tong-quan`), chỉ quản trị trường thấy.
- Khối **"Hôm nay"**: số buổi **"Đang diễn ra"**, **"Sắp tới"**, **"Đã dạy"**, **"Quá giờ, chưa kết thúc"**, **"Đã huỷ"** (ngày không có buổi thì hiện "Hôm nay không có buổi học"), nút **"Mở bảng điều phối"**; bốn thẻ cảnh báo **"Buổi tới chưa có giáo viên"**, **"Giáo viên chưa bắt đầu buổi"**, **"Buổi đã dạy chưa điểm danh"**, **"Trùng phòng hoặc giáo viên"**; bấm thẻ mở Điều phối lịch đã lọc đúng các buổi đó (có chip bộ lọc để bỏ).
- Khối **"Lớp"**: sĩ số, tiến độ đã dạy/tổng, chuyên cần 30 ngày (dưới 70% là thấp), số buổi chưa điểm danh, ngày kết thúc kèm nhãn **"Sắp kết thúc"** (còn không quá 3 buổi). Khối **"Giáo viên"**: số buổi và giờ đã dạy, giờ đã xếp 7 ngày tới, đúng giờ, trễ, dạy thay, không bắt đầu; nhãn **"Chưa có buổi nào"** và **"Nhiều việc"** (trên 20 giờ một tuần); nút **"Đối chiếu lịch dạy"**. Khối **"Học viên cần liên hệ"**: vắng liền từ 2 buổi hoặc chuyên cần dưới 70%; Limio không tự gửi tin. Mục **"Các số được tính thế nào"** giải thích cách tính.
