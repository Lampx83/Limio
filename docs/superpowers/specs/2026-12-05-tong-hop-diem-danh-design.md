# Trang tổng hợp điểm danh cả khoá (CENTER.C2)

Ngày: 2026-12-05. Trạng thái: chủ dự án đã duyệt 2026-12-05; cùng ngày yêu cầu thêm sửa tay từng ô (§3.6).

## 1. Mục đích

Giảng viên muốn xem kết quả điểm danh theo kiểu màn bài nộp assignment: số liệu ở trên, bảng ở dưới, nhìn vào biết sinh viên nào có mặt, vắng mặt. Trang mới gom mọi buổi của lớp vào một bảng: **mỗi sinh viên một dòng, mỗi buổi một cột**, lọc theo lớp.

## 2. Các hướng đã xét

| Hướng | Nội dung | Đánh đổi |
|---|---|---|
| A | Một bảng cho mỗi buổi, thay danh sách ở màn QR và trang buổi | Giống assignment nhất, nhưng không thấy ai nghỉ nhiều |
| B | Chỉ thay bốn ô ở màn QR | Nhanh nhất, trang buổi vẫn như cũ |
| **C (chủ dự án chọn)** | Thêm trang tổng hợp cả khoá, lọc theo lớp, mỗi buổi một cột | Thấy được chuyên cần cả kỳ, làm nhiều hơn |

## 3. Thiết kế

### 3.1. Lối vào

- Đường dẫn: `/instructor/courses/[id]/diem-danh`.
- Nút "Tổng hợp điểm danh" ở tab "Lớp học" của khoá.
- Liên kết "Xem theo từng buổi" ở khối "Chuyên cần" của trang lớp, mở trang với đúng lớp đó (`?lop=<sectionId>`).

### 3.2. Chọn lớp

Mỗi lớp có lịch riêng nên cột buổi của các lớp không trùng nhau.

- Chọn **một lớp**: bảng đầy đủ, mỗi buổi một cột. Mặc định là lớp đầu tiên theo tên.
- Chọn **Tất cả lớp**: một bảng chung có cột "Lớp", chỉ có số đếm và chuyên cần, **không có cột buổi**.
- Khoá chưa chia lớp: không hiện ô chọn, vào thẳng bảng "Cả khoá".
- Nhóm mặc định hiện là "Chưa xếp lớp" khi khoá đã chia lớp và nhóm còn người hoặc đã có điểm danh.

### 3.3. Bảng

```
Tổng hợp điểm danh · Thiết kế UI/UX                     Lớp: [ K65A ▾ ]

[ 3 Sinh viên ]  [ 4 Buổi ]  [ 78% Chuyên cần ]  [ 1 Cần chú ý ]

[ Tìm theo tên, email... ]

STT  Sinh viên    03/12  05/12  10/12  17/12   Có mặt  Muộn  Vắng  Có phép  Chuyên cần
 1   An Nguyễn      ✓      ✓      M      –        2      1     0      0       100%
 2   Bình Trần      ✓      V      V      –        1      0     2      0        33%
 3   Chi Lê         P      ✓      ✓      –        2      0     0      1       100%

✓ Có mặt   M Muộn   V Vắng   P Có phép   – Chưa điểm danh
```

- **Cột buổi:** buổi không huỷ và đã bắt đầu, hoặc đã có dòng điểm danh; gồm cả buổi tự tạo khi điểm danh QR. Xếp cũ trước, mới sau. Tiêu đề là ngày (thêm giờ khi một ngày có hai buổi), bấm vào mở trang điểm danh của buổi đó (trừ cột người xem không được xếp dạy, vì trang buổi không cho họ vào).
- **Ô:** có ký hiệu chữ và màu; rê chuột hoặc trình đọc màn hình thấy tên trạng thái đầy đủ. "Chưa điểm danh" khác "Vắng".
- **Chuyên cần:** cùng công thức với khối "Chuyên cần" đang có: (có mặt + muộn) / (có mặt + muộn + vắng). Có phép và chưa điểm danh không tính. Chưa có dữ liệu thì hiện "—".
- **Cần chú ý:** vắng từ 2 buổi liên tiếp trở lên (ngưỡng đang dùng); dòng được tô nền và ghi rõ số buổi.
- **Tìm và sắp xếp:** tìm theo tên hoặc email, không phân biệt dấu; sắp xếp theo tên, số buổi vắng, chuyên cần.
- **Màn hẹp:** bảng cuộn ngang, cột tên đứng yên.
- **Sinh viên:** người đang ghi danh ở lớp (cùng cách lấy danh sách với khối "Chuyên cần").

### 3.4. Quyền

Kiểm ở máy chủ. Người quản lý khoá thấy mọi lớp. Giảng viên chỉ dạy thấy đúng những lớp mình được xếp; "Tất cả lớp" của họ cũng chỉ gồm các lớp đó. Người khác và sinh viên không xem được. Ghi chú điểm danh không đưa vào bảng.

### 3.5. Dữ liệu

Không đổi schema, không có sự kiện mới, không có API mới. Bài làm QR đã hết giờ được chốt trước khi đọc, như trang buổi đang làm.

### 3.6. Sửa tay một ô (thêm theo yêu cầu "cho phép GV sửa tay tick có mặt/vắng mặt cho một thành viên")

- Chọn một lớp rồi bấm vào ô: hộp mang tên sinh viên, buổi và trạng thái hiện tại, bốn nút "Có mặt", "Muộn", "Vắng", "Có phép". Bấm là lưu ngay; bấm đúng trạng thái đang có thì chỉ đóng.
- Hộp giữa màn hình (không phải menu thả cạnh ô, vì khung bảng cuộn ngang sẽ cắt mất).
- Ghi qua `PUT /api/meetings/{id}/attendance` của trang buổi: cùng quyền, cùng hạn sửa (30 phút trước giờ học đến 7 ngày sau buổi), cùng sự kiện `attendance.student.marked`. Ghi chú đã có giữ nguyên.
- Máy chủ cho biết từng cột có sửa được không (`lock`: không được xếp dạy / quá hạn / chưa đến giờ). Cột bị khoá không bấm được, rê chuột thấy lý do.
- Nhấp đúp vào ô không lưu gì: cú nhấp thứ hai trong hộp bị bỏ qua. Mạng treo quá 15 giây thì thôi chờ và báo chưa chắc đã lưu.
- Lưu hỏng thì hộp vẫn mở kèm lý do. Lưu được thì ô đổi ngay và số liệu được tải lại.

### 3.7. Điểm quiz trong ô (chủ dự án: "chỉ cần hiện điểm quiz luôn vào cột từng ngày là được")

- Buổi điểm danh bằng quiz: ô của người có bài đã đóng hiện "số câu đúng/số câu" thay ký hiệu; màu nền vẫn là trạng thái điểm danh, chưa điểm danh thì viền trơn. Ô không có bài giữ ký hiệu cũ.
- Một buổi có nhiều lượt: lấy lượt đạt gần nhất, không có thì lượt đã đóng gần nhất (như màn theo dõi quiz). Bài đang làm chưa hiện.
- Quyền: điểm chỉ trả về cho buổi người xem được dạy (như màn theo dõi quiz); chế độ "Tất cả lớp" không có.
- Không thêm cột tổng điểm quiz. Sửa tay trạng thái không đổi điểm.

### 3.8. Chữ trong ô khi không gắn quiz

- Ô không có điểm quiz ghi bằng chữ: "Có mặt", "Muộn", "Vắng", "Có phép"; chưa điểm danh vẫn là dấu gạch. Thay cho các ký hiệu ✓ M V P ở §3.3.
- Chủ dự án ban đầu nêu "Vắng/Tham gia", sau đó chốt dùng "Có mặt" để trùng tên với các màn điểm danh khác.

### 3.9. Xuất Excel (chủ dự án: "bổ sung nút xuất file ra excel")

- Nút "Xuất Excel" cạnh ô lọc, hiện khi bảng có sinh viên. Gọi `GET /api/courses/[id]/attendance-export?lop=`; quyền và phạm vi lớp đúng như trang vì dữ liệu đi qua `getCourseAttendanceOverview`.
- Tệp theo lớp đang chọn, đủ mọi sinh viên (không theo ô tìm, ô sắp xếp). "Tất cả lớp": mỗi lớp được xem một trang tính, có đủ cột buổi.
- Cột: STT, Sinh viên, MSSV (do sinh viên tự khai), Email, mỗi buổi một cột, Có mặt, Muộn, Vắng, Có phép, Chuyên cần (số phần trăm; chưa có số liệu thì trống).
- Ô buổi ghi bằng chữ và tô màu theo trạng thái; chưa điểm danh là dấu gạch. Buổi quiz ghi cả hai, ví dụ "Có mặt (2/3)", vì tệp in đen trắng hoặc lọc theo chữ vẫn phải đọc được trạng thái.

## 4. Chưa làm đợt này

Đưa ô về "chưa điểm danh"; sửa ghi chú trong bảng (sửa ở trang buổi); sửa quá hạn 7 ngày; tải CSV; đổi màn theo dõi QR và trang buổi; màn cho sinh viên.

## 5. Tiêu chí nghiệm thu

- [ ] **Cho** khoá có hai lớp, **khi** người quản lý khoá chọn một lớp, **thì** bảng có đúng sinh viên và đúng các buổi của lớp đó.
- [ ] **Cho** một buổi đã diễn ra mà một sinh viên chưa được đánh dấu, **thì** ô là "Chưa điểm danh", không phải "Vắng", và không làm đổi chuyên cần.
- [ ] **Cho** buổi đã huỷ hoặc buổi tương lai chưa có dòng điểm danh, **thì** không có cột.
- [ ] **Cho** buổi tự tạo khi điểm danh QR, **thì** có cột và hiện đúng kết quả.
- [ ] Số có mặt, muộn, vắng, có phép và chuyên cần khớp khối "Chuyên cần" của trang lớp.
- [ ] **Khi** chọn "Tất cả lớp", **thì** có cột "Lớp", không có cột buổi, đủ sinh viên của các lớp được xem.
- [ ] **Cho** giảng viên chỉ dạy lớp A, **khi** mở trang hoặc đổi `?lop=` sang lớp B, **thì** không thấy dữ liệu lớp B.
- [ ] **Cho** sinh viên hoặc giảng viên khoá khác, **thì** bị từ chối.
- [ ] Khoá chưa chia lớp vào thẳng bảng "Cả khoá".
- [ ] **Cho** sinh viên đã nộp quiz điểm danh, **thì** ô buổi đó hiện số câu đúng trên số câu, kể cả khi không đạt.
- [ ] **Cho** giảng viên không được xếp dạy buổi đó, **thì** không nhận được điểm quiz của buổi.
- [ ] **Cho** buổi còn trong hạn sửa, **khi** giảng viên bấm ô và chọn một trạng thái, **thì** điểm danh được lưu, ô và số liệu đổi theo.
- [ ] **Cho** buổi quá hạn, chưa đến giờ, hoặc không xếp giảng viên đó dạy, **thì** ô không bấm được và nói lý do; gọi thẳng API vẫn bị từ chối.
- [ ] **Khi** bấm "Xuất Excel" ở một lớp, **thì** tệp có đúng sinh viên, đúng các buổi và đúng trạng thái từng ô của lớp đó.
- [ ] **Khi** xuất ở "Tất cả lớp", **thì** mỗi lớp được xem là một trang tính.
- [ ] **Cho** người không có quyền xem lớp, **khi** gọi thẳng đường xuất, **thì** bị từ chối và không nhận được dữ liệu.
- [ ] Giao diện giảng viên mới được ghi vào `GIAO-DIEN.md` và kho hướng dẫn của Lily.
