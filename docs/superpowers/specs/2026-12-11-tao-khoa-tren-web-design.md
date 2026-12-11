# Tạo khoá học hoàn toàn trên web

## Vì sao

Thầy Lâm, 11/12/2026: «Việc tạo các khoá này phải làm được hoàn toàn trên UI của Limio nhé». Limio sẽ là nơi sản xuất khoá học cho nhiều môn, học liệu do AI biên soạn. Không ai phải mở phiên Claude hay ssh để làm một khoá.

Luồng thầy đã duyệt: **Khai báo → Dàn bài → Chọn món → Bài mẫu → Sản xuất → Đăng**.

## Đợt này làm gì

Phần chung cho mọi môn: bước 1–3 và hàng việc cho máy. Bước 4–6 và các máy sinh nội dung làm sau (phạm vi video, bài hát, sách lật chờ thầy chốt).

Không làm: chuyển các máy English Idioms sang hàng việc mới; cho giảng viên thường dùng (chỉ quản trị, vì máy sinh dùng chung GPU).

## Thiết kế

- **Một khoá là một giáo trình.** Tạo khoá nháp bằng `createCourse`, đồng thời khai `SiteSetting course-materials:<slug>` để trang Học liệu, ô tích và lựa chọn «máy đang làm giáo trình» dùng được ngay.
- **`CourseProduction`**: mô tả «dạy gì, cho ai», chữ lấy từ tài liệu tải lên, dàn bài đang sửa, lúc chốt.
- **Dàn bài** do LLM tự host soạn (`callJsonModel`), quản trị sửa tay hoặc ghi yêu cầu để soạn lại. Chốt thì tạo chương và bài thật.
- **`ProductionJob`** là hàng việc: mỗi dòng là một món của một bài (hoặc của cả khoá). Máy nhận việc qua `POST /api/ops/viec` (khoá bằng `CRON_SECRET`). Chỉ giao việc của giáo trình đang chọn, món đang tích, và đã đủ món phải có trước. Lỗi thì tự xếp lại, chờ lâu dần, tối đa một giờ; không bỏ cuộc.

## Tiêu chí nghiệm thu

1. Cho quản trị ở `/admin/tao-khoa`, khi nhập tên và mô tả (có hoặc không tài liệu Word/PDF/chữ) rồi bấm tạo, thì có một khoá nháp, hiện thành một cột riêng trong bảng chọn việc, và trang chuyển sang bước 2.
2. Khi bấm «AI soạn dàn bài», thì thấy chương và bài; đổi tên, bỏ, thêm được; ghi yêu cầu để soạn lại được. AI lỗi thì hiện lý do, dàn bài đang có không mất.
3. Khi bấm «Chốt dàn bài», thì khoá có đúng các chương, bài đó. Bấm hai lần không tạo trùng.
4. Ở bước 3, tích món nào được lưu món đó. Bấm «Làm thử Bài 1» thì xếp một việc cho mỗi món đã tích; bấm lại không tạo trùng.
5. Máy có khoá chỉ nhận được việc đúng giáo trình đang chọn, món đang tích, đã đủ món trước. Không có khoá thì 401. Báo lỗi thì việc được xếp lại và trang hiện lý do.
6. Người không phải quản trị không vào được trang và không gọi được API.
