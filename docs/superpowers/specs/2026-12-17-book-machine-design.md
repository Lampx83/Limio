# Máy tạo sách: thiết kế (bản nháp 17/12/2026, chờ thầy duyệt)

## 1. Mục đích

Thầy nhập tên một giáo trình (HSK, French Idioms, IELTS, TOEIC…) và cung cấp tài liệu. Máy tự quyết cuốn sách xây từ đơn vị nào («hạt nhân»), gom lại thành Lesson, Book, Collection, lập quan hệ trước–sau, rồi tự chạy ra toàn bộ nội dung. Thầy chỉ duyệt ở vài cổng.

Thứ tự làm theo lời thầy: **trước hết thể hiện mô hình này trên các sách đã có** (English Idioms, Vietnamese Idioms, HSK, Tiếng Anh 6), rồi mới đến sách mới.

## 2. Mô hình

**Hạt nhân (nucleus)** là đơn vị nhỏ nhất mà sách được xây từ đó. Mỗi hạt nhân chứa nhiều **thành phần**. Một sách khai một hoặc vài **loại hạt nhân**, mỗi loại có **công thức** (danh sách thành phần).

| Sách | Loại hạt nhân | Số thật (đã kiểm) |
|---|---|---|
| English Idioms | thành ngữ | 1.059 cụm, không trùng |
| Vietnamese Idioms | thành ngữ, tục ngữ | 30 cụm (mới Book 1) |
| HSK | từ vựng; điểm ngữ pháp | chưa đếm đủ (HSK 4: 1.000 từ, 76 điểm theo đề cương) |
| Tiếng Anh 6 | từ vựng; điểm ngữ pháp; kỹ năng | 100 thẻ từ, 6 Unit |

Bài hội thoại của HSK và Unit của Tiếng Anh 6 là sản phẩm ghép từ nhiều hạt nhân, không phải hạt nhân.

**Thành phần** là một thứ cụ thể bên trong hạt nhân: nghĩa, ví dụ, tiếng đọc, tranh, clip, câu hỏi… Mỗi thành phần khai: máy nào làm, cần thành phần nào có trước, cách soát, tốn CPU hay GPU. English Idioms hiện có khoảng 14 thành phần mỗi thành ngữ (nghĩa, phát âm, tiếng đọc, 3 ví dụ, mẹo nhớ, chuyện nguồn gốc nếu có nguồn, tranh nguồn gốc, tranh mực, phim 4 cảnh, video dọc, 3 câu hỏi, thẻ ôn).

**Tầng gom.** Hạt nhân → Lesson → Book → Collection. Mỗi sách khai luật gom (ví dụ English Idioms: 6 cụm cùng họ tình huống và độ khó thành 1 Lesson; 5 Lesson thành 1 Book; 5 Book thành 1 Collection «Bộ»).

**Quan hệ.** Ba loại, đều ghi thành dữ liệu:
1. giữa thành phần: thành phần này cần thành phần kia có trước (đã có trong `STANDARD_STEPS`);
2. giữa hạt nhân: học trước, ôn lại (bài ôn lấy mẫu từ Book trước), cùng họ;
3. giữa các tầng gom: thứ tự Lesson, Book, Collection.

## 3. Xây trên cái đã có, không làm lại

- Trang Học liệu (`/admin/tien-do-hoc-lieu`) và bản khai giáo trình (`Profile` trong `courseProfiles.ts`, lưu ở `SiteSetting` khoá `course-materials:<mã>`) đã có: chia Book, đồ thị bước có `needs`, ô tích việc, nút Chạy. Thầy đã dặn «tổng quát hoá lên, đều là Courses» (11/12). Máy tạo sách **mở rộng bản khai này**, thêm: loại hạt nhân, công thức, luật gom, quan hệ, nguồn tài liệu.
- Các máy làm việc hiện có (Qwen, Vidgen, quay phim, dựng sách lật, đưa lên web) **giữ nguyên**. Máy tạo sách chỉ quyết định việc nào đến lượt rồi giao cho máy đó.
- Cấu trúc web của LMS (Khoá → Chặng → Bài) **không đổi**. Collection, hạt nhân và quan hệ nằm ở lớp mới, đọc được từ web.

## 4. Sổ cái hạt nhân

Danh sách hạt nhân, quan hệ và trạng thái từng thành phần lưu trong **database của web (Prisma)**, không lưu bằng tệp trong git. Lý do: tệp kịch bản trong git đã lỗi thời so với bản trên máy 232 (máy phim tự sửa), và trang quản trị, máy 224, máy 232 cùng cần đọc một nơi. Các máy làm việc báo kết quả về sổ cái. Chi tiết bảng để người xây quyết.

## 5. Cách máy chạy

Với mỗi (hạt nhân, thành phần) chưa xong mà các thành phần nó cần đã xong và cổng duyệt đã qua, máy xếp việc vào đúng máy làm. Lỗi thì chạy lại, không bỏ cuộc; dừng thì ghi rõ vì sao và ở món nào. Nhường GPU bằng thứ tự hàng đợi, không tạo tệp giữ máy khác.

## 6. Giáo trình mới từ một từ khoá

Thầy nhập: tên, ngôn ngữ giải thích cho người đọc, tài liệu (danh sách từ hay đề cương, PDF, đường dẫn). Máy lập kế hoạch đề xuất: loại hạt nhân, công thức, danh sách hạt nhân (mỗi cái kèm nguồn), luật gom, quan hệ. **Hạt nhân nào không có nguồn đáng tin thì loại; không ghi nguồn gốc chưa xác minh.**

Cổng thầy duyệt:
1. kế hoạch, danh sách hạt nhân, dàn nhân vật;
2. Book 1 bản nháp;
3. nút Đăng (khoá chỉ ở dạng nháp đến lúc đó).

Giữa các cổng máy tự chạy.

## 7. Các giai đoạn

1. **Mô hình và bản đồ hạt nhân của bốn sách có sẵn.** Nhập hạt nhân, tầng gom, quan hệ tường minh từ dữ liệu có thật; trang quản trị hiện cây Collection → Book → Lesson → hạt nhân → thành phần (có, thiếu, lỗi). Chưa sinh gì mới. Đây là phần làm trước.
2. **Máy tính việc còn thiếu và giao việc.** Kiểm chứng: với English Idioms, việc máy tính ra phải khớp thực tế (cái gì đã có, cái gì thiếu). Rồi cho Vietnamese Idioms Book 2 chạy bằng máy này.
3. **Máy lập kế hoạch cho giáo trình mới.** Phép thử đầu: cho máy đọc tài liệu của một sách đã có, xem nó có tự suy ra đúng hạt nhân, cách gom, quan hệ không. Rồi thử một giáo trình mới (French Idioms hoặc TOEIC).

## 8. Không làm

- Không viết lại các máy làm việc hiện có.
- Không đổi cấu trúc Khoá → Chặng → Bài của LMS.
- Không tự đăng khoá lên web.
- Không tự bịa thành ngữ, nguồn gốc, trích dẫn.

## 9. Ràng buộc đã biết

- GPU máy 232 là nút cổ chai: riêng clip phim English Idioms còn hơn 4.000 đoạn, mỗi đoạn khoảng 7 phút. Sách mới xếp hàng sau.
- English Idioms chỉ ở limio.vn, không lên máy HUST; tính năng riêng một trường bật bằng biến môi trường, không viết cứng theo tên miền.
- Quy ước kho mã: ba module nghiệp vụ không import lẫn nhau; mọi thay đổi database qua `prisma migrate`.
- Luật chung đã chốt cho các Book Idioms (không vẽ trẻ em trong cảnh nguy hiểm, thành ngữ phải có thật, tranh mực không xoá phông, ảnh duyệt trước khi quay clip…) phải thành luật của công thức, không lặp lại thủ công cho từng sách.

## 10. Em đã tự chọn (thầy kiểm lại)

- HSK có hai loại hạt nhân (từ vựng, ngữ pháp); bài khoá là sản phẩm ghép.
- Sổ cái trong database, không trong tệp git.
- Mở rộng `Profile` có sẵn, không làm bản khai mới.
- Collection = «Bộ» như thầy đặt tên 08/12 (5 Book một bộ), nay thành dữ liệu thật.
- Ba cổng duyệt như ở mục 6.

## 10b. Em chốt thêm sau khi một người đọc thử soát (thầy kiểm lại)

- **Giai đoạn 1 chỉ đọc.** Sổ cái được nhập từ dữ liệu có sẵn; trang Học liệu hiện tại vẫn đọc số từ `Profile` và database như cũ, không đổi. Cây hạt nhân là một chế độ xem mới đặt cạnh. Chưa có việc nào bị máy mới điều khiển.
- **Giai đoạn 2 không để hai bên cùng xếp một việc.** Chuyển từng món, mỗi món chỉ có MỘT bên xếp. Món nào chuyển sang máy mới thì cờ `auto` cũ của món đó tắt. Bắt đầu bằng món chưa có máy tự chạy. Ô tích việc của thầy vẫn là cầu dao: chưa tích thì máy mới không xếp việc. Tránh chạy trùng trên GPU 232.
- **Danh sách hạt nhân của English Idioms lấy từ đề cương** (`syllabus/syllabus.json`: 177 Lesson, 1.059 cụm, đã kiểm). Database của web dùng để đo «đã có gì». Hai nguồn lệch nhau thì báo cho thầy, máy không tự chọn bên thắng.
- **Mỗi thành phần khai nó thuộc tầng nào**: hạt nhân (nghĩa, ví dụ, tiếng đọc, tranh, phim 4 cảnh của từng thành ngữ, câu hỏi), Lesson, Book (sách lật, PDF) hay Collection. Cách xếp từng thành phần là việc của người xây, dựa trên cách các máy hiện tại đang làm.
- **Quan hệ của sách có sẵn: chỉ nhập cái có dữ liệu thật** (thứ tự Lesson và Book, bài ôn lấy mẫu từ Book nào, họ tình huống nếu đề cương có ghi). Cái nào chưa có thì để «chưa có dữ liệu», không đoán.
- **Book nối với Khoá thế nào**: qua quy tắc chia Book đã có trong `Profile` (English Idioms: một Chặng là một Book; HSK và Tiếng Anh 6: một Khoá là một Book hay một quyển). Collection là tầng tuỳ chọn, chỉ lưu trong sổ cái; HSK và Tiếng Anh 6 có thể không dùng. Book 36 «Extra» là ngoại lệ, không thuộc Bộ nào.
- **Luật chung (không trẻ em trong cảnh nguy hiểm, thành ngữ phải có thật…)**: ở giai đoạn 1–2 chỉ là cổng chặn trước khi giao việc cho sách mới; các máy cũ vẫn giữ luật riêng của chúng. Dồn luật về một chỗ để máy cũ cũng đọc từ công thức là việc về sau, chưa nằm trong thiết kế này.
- **Cổng duyệt với sách có sẵn**: các khoá đã đăng coi như đã qua cổng. Sách có sẵn nhận Book mới (ví dụ Vietnamese Idioms Book 2) vẫn qua cổng 1 (danh sách thành ngữ có nguồn), còn cổng 2 (Book mẫu) chỉ áp cho Book đầu của một sách mới hoàn toàn.

## 11. Để người xây quyết

Tên bảng và cột, cách các máy báo về sổ cái, cách nhập hạt nhân của từng sách có sẵn, giao diện cây, cách đo «thành phần đã có» cho từng loại.

## 12. Còn mở

- Nguồn danh sách từ và ngữ pháp HSK nằm ở đâu để nhập (bản chuẩn trong tài liệu hay trong database)? Chưa xác minh.
- IELTS, TOEIC: hạt nhân là gì (một dạng câu hỏi, một kỹ năng, một từ)? Để máy lập kế hoạch đề xuất, thầy duyệt; chưa quyết trước.
- Qwen trên 232 có đủ giỏi để lập kế hoạch không: sẽ biết sau phép thử ở giai đoạn 3.
