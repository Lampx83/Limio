# Kiểm tra đầu vào (placement test) của khoá luyện nghe

> 30/12/2026. Người dùng duyệt thiết kế trong chat ngày 30/12/2026. Chưa có đề thật: phần này là tính năng, đề nạp sau.

## Mục đích
Sinh viên mới vào khoá biết trình độ nghe của mình và nên bắt đầu từ bài nào. Kết quả là gợi ý, không khoá bài nào.

## Cách làm (đã chọn)
Dùng đề thi thử có sẵn (`Exam.mockMode`): không cần ca thi, có thử loa, giới hạn lượt nghe, tự chấm. Thêm một lớp mỏng: đề nào là đề đầu vào của khoá,
mỗi mức cần bao nhiêu điểm, chương nào thuộc mức nào. Phương án bị loại: dạng bài riêng (phải làm lại soạn đề, audio, chấm).

## Quyết định
- Bốn mức cố định: A1→A2, A2→B1, B1→B2, B2→C1. Điểm tối thiểu của từng mức do người sửa khoá nhập (điểm thô của đề), mức đầu luôn từ 0, tăng dần;
  mức để trống là đề không xếp tới. Có thể để trống A2→B1 mà vẫn dùng mức trên.
- Trình độ tính khi đọc từ điểm lượt mới nhất đã chấm, không lưu riêng: đổi mức điểm là kết quả cũ đổi theo.
- Bài gắn mức theo CHƯƠNG (`moduleLevels`), không gắn từng bài: khoá đi theo giai đoạn. Chương chưa gắn thì không được gợi ý.
- Mỗi người một lượt. Người dạy cho làm lại: một lần bấm mở đúng một lượt (dấu thời gian, lượt mới bắt đầu sau đó là dùng hết).
- Đề đầu vào không hiện ở khối "Thi thử" và không luyện đề được (luyện đề cho xem đáp án).

## Tiêu chí nghiệm thu
1. Khoá đã đặt đề đầu vào đã xuất bản → sinh viên chưa làm thấy thẻ mời ở đầu trang khoá với số câu, số phút. Chưa đặt, hoặc đề còn nháp → không có thẻ.
2. Nộp xong, đề chấm máy hết → thấy ngay trình độ, điểm, bài nên bắt đầu. Đề còn câu chờ chấm → nói rõ đang chờ, không đoán trình độ.
3. Điểm đúng bằng mức tối thiểu thì thuộc mức đó.
4. Bài thuộc mức của sinh viên có nhãn "Phù hợp với bạn"; bài khác vẫn mở được. Bài ẩn hoặc khoá không được gợi ý.
5. Mức chưa có bài → "Khoá chưa có bài cho mức này", không gợi ý bài mức khác như thể phù hợp.
6. Đã nộp → không bắt đầu được lượt mới (cả khi gọi thẳng API với `retake`). Người dạy cho làm lại → được đúng một lượt mới.
7. Đề đầu vào không có ở khối "Thi thử"; gọi thẳng luyện đề bị từ chối.
8. Chỉ người sửa khoá đặt được đề và mức điểm; mức điểm không tăng dần, vượt tổng điểm, đề khoá khác, đề nháp → bị từ chối.
9. Người dạy thấy trình độ và điểm trong "Kết quả luyện nghe"; giảng viên chỉ dạy chỉ thấy và chỉ mở lại cho lớp được xếp.
10. Sự kiện `course.placement.{configured,removed,retake_granted}` chỉ mang id, không tính là hoạt động học. `deleteUser` xoá dấu "cho làm lại".

## Ngoài phạm vi
Khoá không có bài nghe ba giai đoạn; nhân bản khoá không chép thiết lập này; tự tính mức điểm.

## Bổ sung khi thử

- Sinh viên **không xem được đáp án** của đề đầu vào sau khi nộp (chặn ở `getExamAttemptReview`), kể cả khi đề bật "hiện kết quả sau khi nộp": đề dùng lại cho người mới và cho lượt làm lại.
- Người chưa vào bài nào và chưa làm bài đầu vào: nút chính ở đầu trang khoá là "Làm bài kiểm tra" thay cho "Bắt đầu: Lesson 1".
