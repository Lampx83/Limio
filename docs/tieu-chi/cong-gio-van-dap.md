# Cộng giờ cho vấn đáp AI (A6)

Trạng thái: chốt ngày 2026-12-29 (cả từng người lẫn cả lớp; 2, 5, 10 phút). Đã code.

## Vì sao

Đang vấn đáp mà sinh viên cần thêm giờ (mạng chập chờn, micro lỗi, AI trả lời chậm) thì giảng viên chưa làm gì được.
Đề thi viết đã có "+5p"; vấn đáp bị chặn dùng hành động đó (`loadAttemptForAction` từ chối `kind = oral`, để tránh
"buộc nộp" chấm 0 điểm).

## Cách làm

Dùng lại đường gia hạn của thi viết (tăng `ExamAttempt.durationSec`, sự kiện `exam.attempt.extended`, báo qua luồng
Live), mở riêng cho vấn đáp **chỉ** hành động cộng giờ; buộc nộp, huỷ tư cách, reset phiên vẫn bị chặn.
Không chọn: sửa "Thời lượng mỗi lượt thi" của ca, vì chỉ áp cho lượt bắt đầu sau đó, người đang thi không đổi.

## Phạm vi đã chốt

- Cả hai: nút cộng giờ trên từng thẻ sinh viên đang thi, và một nút "cộng cho cả lớp đang thi" ở đầu trang.
- Chọn được 2, 5 hoặc 10 phút; có hỏi xác nhận; cộng được nhiều lần.

## Tiêu chí nghiệm thu

- [x] Given sinh viên đang thi, When giảng viên cộng N phút, Then đồng hồ trên thẻ ở trang Live tăng N phút.
- [x] Given sinh viên đang mở sẵn phòng vấn đáp (gõ chữ hoặc giọng nói), When được cộng giờ, Then trong khoảng 10 giây
  đồng hồ tăng theo, không phải tải lại trang, không mất chữ đang gõ, và có dòng báo "được cộng thêm N phút".
- [x] Given được cộng giờ, When tới hạn cũ, Then phòng thi không tự kết thúc và máy chủ (lượt hỏi-đáp, cron tự nộp)
  không đóng lượt; tới hạn mới mới đóng. Kể cả khi cộng ở vài giây cuối.
- [x] Các mốc báo còn 5, 2, 1 phút báo lại theo hạn mới.
- [x] Lượt đã quá hạn nhưng chưa bị đóng: N phút tính từ lúc bấm.
- [x] Lượt đã nộp hoặc đã hết giờ: không cộng được, không mở lại.
- [x] Chỉ người được sửa đề mới cộng được.
- [x] Mỗi lượt được cộng ghi một `LearningEvent` `exam.attempt.extended`.
- [x] Cộng cả lớp: áp cho mọi lượt đang thi lúc bấm và báo số người được cộng. Người vào sau dùng thời lượng của ca.
- [x] Nhãn "Thời lượng" ở trang Live hiện thời lượng của ca đang mở (hiện đang lấy mặc định của đề).
- [x] Cập nhật `GIAO-DIEN.md` và hướng dẫn của Lily.
- [x] Có test cho phần máy chủ và đồng hồ phía sinh viên.
