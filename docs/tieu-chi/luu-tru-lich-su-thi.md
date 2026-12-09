# Lưu trữ lần thi trong Lịch sử thi

Giảng viên cất gọn những lần thi đã xong khỏi Lịch sử thi mà không mất dữ liệu, và có chỗ xem lại.

## Quyết định thiết kế (em chọn, thầy/cô có thể đổi)

- **Cột riêng `ExamSession.archivedAt`**, không dùng `status = archived`. `status` còn dùng để đóng/mở ca thủ công; dùng chung thì bỏ lưu trữ không biết trả về trạng thái nào. Ca đã mang `status = archived` từ nút "Lưu trữ ca" (khi xoá ca có bài) vẫn được coi là đã lưu trữ.
- **Chỉ lưu trữ được ca đã đóng.** Ca đang mở hoặc chưa tới giờ không có nút.
- **Lưu trữ không đổi gì với thí sinh và kết quả**: bài làm, điểm, file điểm, link kết quả của thí sinh giữ nguyên. Chỉ ẩn khỏi danh sách mặc định.
- **"Đã lưu trữ" là nút ở đầu trang, không phải tab hình thức**: thanh tab cuộn ngang trên màn hình hẹp và sẽ giấu nó.
- **Không có hộp xác nhận** vì bỏ lưu trữ được ngay.
- Dùng lại sự kiện `exam.session.updated` (trường `archived`), không thêm loại sự kiện mới; payload chỉ id.

## Tiêu chí

1. **Given** ca đã đóng ở Lịch sử thi, **When** bấm "Lưu trữ" trên thẻ, **Then** thẻ biến khỏi các tab Tất cả / Link thi nhanh / Thử nghiệm câu hỏi / Kỳ thi chính thức và số trên tab giảm đi 1.
2. **Given** ca đang mở (hoặc chưa tới giờ), **Then** thẻ không có nút "Lưu trữ"; gọi thẳng API vẫn bị từ chối.
3. **Given** có ca đã lưu trữ, **When** bấm nút "Đã lưu trữ" ở góc phải đầu trang Lịch sử thi (nút hiện số lượng), **Then** thấy đủ các ca đó (mọi hình thức, có nhãn hình thức); nút "Về Lịch sử thi" quay lại.
4. **Given** thẻ trong tab "Đã lưu trữ", **When** bấm "Bỏ lưu trữ", **Then** ca về lại danh sách chính, đúng tab hình thức của nó.
5. Thẻ đã lưu trữ vẫn có "Xem lại", "Kết quả", "Tải" như thẻ thường.
6. Nút "Lưu trữ ca" trong hộp thoại xoá (ca đã có bài) dùng cùng cơ chế mới: sau khi bấm, ca nằm ở trang "Đã lưu trữ".
7. Chỉ người sửa được ca mới lưu trữ / bỏ lưu trữ được (cùng quyền với sửa ca).
8. Ca đã lưu trữ không làm thay đổi trang Tổ chức thi (vốn chỉ hiện ca đang mở), kết quả, hay quyền xem kết quả của thí sinh.
9. Trợ lý Lily và `GIAO-DIEN.md` nói đúng về nút và tab mới.
