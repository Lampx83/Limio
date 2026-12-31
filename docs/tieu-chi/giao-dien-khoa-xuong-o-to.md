# Giao diện "xưởng ô tô" cho khoá English for Automotive Technicians — Acceptance criteria

> 31/12/2026. Mẫu đã duyệt: `docs/hoc-lieu/tieng-anh-o-to/mau-giao-dien/mau-giao-dien.html`. Bước 1 (màu, vạch, ảnh bìa) chỉ là dữ liệu; tài liệu này là bước 2 (mã).

- **AC1 — Chỉ khoá đã khai báo.** Khoá nào có giao diện riêng khai ở `apps/web/src/lib/courseSkin.ts` theo slug. Khoá không khai thì markup và màu không đổi (không có `data-course-skin`).
- **AC2 — Dải đầu trang khoá.** Nền xám than chì thay dải xanh–hồng; bên phải là đồng hồ vòng tua thay cho ảnh bìa (dưới `lg` đồng hồ nằm dưới các ô tiến độ). Bản "xem như học viên" của giảng viên có cùng dải này.
- **AC3 — Đồng hồ đúng tiến độ.** Mặt số 1…n theo số tuần học viên thấy (bỏ chương ẩn); kim = tổng phần đã học của từng tuần (tuần xong = 1 vạch), nên học 0 bài thì kim ở 0, học hết thì ở n. Vạch cuối màu đỏ là tuần thi. Dưới kim ghi tuần đang học và số bài đã xong. Có nhãn cho trình đọc màn hình. Khoá dưới 2 chương thì không vẽ.
- **AC4 — Biểu tượng từng tuần** (ô tô, cửa xe, vô lăng, bugi, thước, cọc tiêu, phích sạc, cờ đích) ở danh sách tuần của trang khoá và đầu thanh bài; lấy số tuần từ tên chương "Tuần N…", không có số thì không có biểu tượng.
- **AC5 — Trong bài học.** Ô tên bài nền xanh sơn xe nhạt; thanh nghe nền than chì, phần đã nghe màu cam; mọi nút, vạch, nhãn xanh chanh trong khung đổi sang màu khoá. Bàn phím và trình đọc màn hình dùng thanh nghe như cũ.
- **AC6 — Đọc được** ở 375 px (không cuộn ngang), nền tối, và khi tắt hiệu ứng chuyển động.
