# Nhà 3D của Rosie: thử nghiệm phương pháp nơi chốn trên Book 1 (A5)

Mỗi bài của Book 1 là một phòng. Người học đứng giữa phòng, quay nhìn từng bức tường; mỗi bức treo hình và tên một thành ngữ.
Trang: `/learn/<khoá>/palace` (khoá tiếng Anh), có đường dẫn ở trang ôn từ vựng.

| # | Cho trước | Khi | Thì |
|---|---|---|---|
| AC1 | Học viên ghi danh còn hạn, khoá đã xuất bản | mở nhà | chỉ có các phòng của Book 1 (chương đầu đang mở); bài ẩn, khoá không có phòng |
| AC2 | | | mỗi phòng treo NỬA số thành ngữ của bài, chia cố định theo từng người học |
| AC3 | Lần đầu thấy một phòng | | ghi `palace.items.assigned` (mã bức treo và không treo, không mang chữ), một lần |
| AC4 | Đang đi xem | bấm bức tranh | hiện nghĩa, đọc to |
| AC5 | Đang nhớ lại | | hình và tên bị giấu; xem đáp án rồi tự bấm nhớ ra / quên → `palace.item.recalled`, gửi lại không ghi hai lần |
| AC6 | Chưa ghi danh, hết hạn, bức không treo cho mình | gửi đánh giá | từ chối |
| AC7 | Máy đặt «giảm chuyển động» | quay | đổi tường không có hiệu ứng xoay |

## Đo hiệu quả

`apps/web/scripts/palace-report.ts <slug>`: với mỗi (người học, thành ngữ đã chia nhóm), lấy lượt ôn thẻ đầu tiên sau ít
nhất 7 ngày; nhớ = không bấm «quên». So hai nhóm trên cùng người học.

Giới hạn, phải nói khi dùng số liệu:
- Người học vẫn thấy cả sáu thành ngữ trong bài; khác biệt đo được là «học bài + treo trong nhà» so với «chỉ học bài».
- Chỉ tính thẻ được ôn lại; ai không ôn thì không có số.
- Hiện khoá có rất ít người học, chưa đủ để kết luận gì.
- Dùng cho bài báo thì phải có đồng ý tham gia nghiên cứu và duyệt đạo đức TRƯỚC khi thu số liệu; trang hiện chỉ báo
  rằng đây là thử nghiệm.

Không XP, không đụng hồ sơ kỹ năng.
