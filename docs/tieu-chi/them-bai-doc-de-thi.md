# Thêm bài đọc vào đề thi dễ tìm hơn

Soạn đề thi có bài đọc kèm các câu hỏi: lối vào hiện chỉ nằm trong menu "⋯" nên giảng viên không tìm thấy (đi tìm ở màn hình "Chọn loại câu hỏi" và không có). Không đổi cách soạn đoạn bài đọc, chỉ thêm hai lối vào tới đúng trình soạn đoạn đã có.

## Tiêu chí

**A. Nút ngay hàng đầu**
1. **Given** giảng viên mở tab Nội dung của một đề thi thường (không phải Khảo sát) đang sửa được, **Then** cạnh nút "Thêm câu hỏi" có nút "Thêm bài đọc". Đề đã chia Phần (nút "Thêm câu hỏi" nằm riêng trong từng Phần) vẫn có nút "Thêm bài đọc" ở hàng đầu.
2. **When** bấm "Thêm bài đọc", **Then** mở trình soạn đoạn bài đọc (cùng trình soạn của "Thêm đoạn bài đọc" trong menu "⋯"), không qua bước "Lấy câu hỏi từ đâu?".
3. Khi đang soạn dở (đang mở trình soạn câu hay đoạn) hoặc đang ở bước "Lấy câu hỏi từ đâu?", nút không hiện (cùng điều kiện với nút "Thêm câu hỏi").
4. Đề Khảo sát và đề chỉ xem (không sửa được) không đổi.

**B. Thẻ trong màn hình Chọn loại câu hỏi**
5. **Given** thêm câu hỏi mới vào đề thi thường, ngoài một đoạn, **Then** ngoài các dạng câu hiện có còn thẻ "Bài đọc + câu hỏi".
6. **When** bấm thẻ đó, **Then** màn hình chọn loại đóng lại và mở trình soạn đoạn bài đọc; không tạo câu nào.
7. Thẻ không hiện khi thêm câu **vào một đoạn** (không có đoạn lồng trong đoạn), khi sửa câu có sẵn, trong Khảo sát, và trong Bài luyện của bài học.
8. Dùng chung `QuestionTypePicker` với Quiz và Ngân hàng câu hỏi: hai nơi đó không đổi (thẻ chỉ hiện khi có truyền lối vào).

**Chung**
9. Hướng dẫn của Lily và `GIAO-DIEN.md` nói đúng về nút và thẻ mới.

## Em tự quyết (thầy/cô có thể đổi)

- Không cho hiện mục "Đoạn bài đọc" rỗng ở mọi đề: nút "Thêm bài đọc" ở hàng đầu đã đủ nhìn thấy, mục rỗng chỉ làm rối đề không dùng bài đọc.
- Giữ nguyên mục "Thêm đoạn bài đọc (đọc hiểu)" trong menu "⋯" (cùng một hành động).
