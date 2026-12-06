# «Nói thử» câu ví dụ của thẻ từ — Acceptance criteria (06/12/2026)

Lộ trình công nghệ English Idioms, mục B3 (thầy duyệt 06/12/2026): ghi âm đọc lại, so từng từ.

- **Given** học viên đã ghi danh ở trang bài của khoá tiếng Anh, **When** thẻ từ có câu ví dụ, **Then** có nút «Nói thử». Xem thử, chiếu lớp, khách, khoá ngôn ngữ khác: không có nút.
- **When** đọc xong (tối đa 20 giây), **Then** từng từ của câu được đánh dấu nghe ra / chưa nghe ra, kèm số từ và chữ máy nghe được.
- Đây là so chữ do máy chuyển giọng nói trả về, **không** phải chấm phát âm từng âm vị; giao diện không được nói quá.
- Quyền: chỉ chính người ghi danh còn hạn, khối và bài không ẩn/khoá; câu mẫu lấy ở máy chủ, không tin máy khách.
- Chi phí: trừ ví AI của người học như các đường nói bằng mic khác; hết ví thì báo, không gọi máy nghe.
- Riêng tư: bản ghi không lưu; sự kiện `vocab.example.read_aloud` chỉ mang id và số.

Chưa làm: bản trên thẻ lật và trang ôn thẻ; chấm âm vị.
