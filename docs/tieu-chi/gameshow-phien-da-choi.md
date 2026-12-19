# Gameshow: trang "Phiên đã chơi" — tiêu chí chấp nhận

> Bản 19/12/2026.

## Vì sao làm

Bảng xếp hạng của màn hình chủ trò đọc từ bộ nhớ tạm, hết sau khoảng 24 giờ, và không có danh sách nào dẫn lại phiên cũ. Điểm và câu trả lời thì vẫn nằm trong cơ sở dữ liệu (`GameParticipant`, `GameAnswer`). Trang này đọc từ đó nên xem được cả các phiên đã chơi trước khi có trang.

## Đã chốt

1. Chỉ **người tạo phiên** xem được kết quả; không mở cho người chơi hay đồng giảng viên.
2. "Đã chơi" nghĩa là chủ trò đã bấm bắt đầu (`startedAt` có giá trị). Phòng chờ chưa bắt đầu không hiện.
3. Không đổi cấu trúc DB, không ghi sự kiện mới (điểm Gameshow vốn chỉ nằm trong phiên).

## AC1 — Danh sách (`/instructor/gameshow/sessions`)

- **Given** giảng viên có phiên đã chơi, **when** mở trang, **then** thấy các phiên của mình, mới nhất trước: tên, thời điểm chơi, mã phòng, số người chơi, số câu đã chơi, người dẫn đầu (chế độ cá nhân).
- Phiên chưa kết thúc có nhãn "Chưa kết thúc". Phiên của người khác không bao giờ hiện.
- Mỗi trang 30 phiên, có "Mới hơn" / "Cũ hơn".
- Chưa có phiên nào thì có lời giải thích và nút tạo Gameshow.
- Vào được từ trang "Tạo Gameshow" (nút "Phiên đã chơi") và từ màn hình kết thúc (nút "Xem kết quả chi tiết").

## AC2 — Kết quả một phiên (`/instructor/gameshow/sessions/[id]`)

- Bảng xếp hạng **đủ mọi người chơi**, kể cả người không trả lời câu nào: hạng, tên, đội (nếu chơi theo đội), điểm, số câu đúng, thời gian trả lời trung bình. Bằng điểm thì cùng hạng.
- Chơi theo đội thì có thêm bảng đội; điểm đội là trung bình cộng, đúng như lúc chơi.
- Từng câu đã chơi: nội dung, số người chọn mỗi phương án, phương án đúng, số người không trả lời, tỉ lệ đúng.
- **Tỉ lệ đúng tính trên số người có trả lời câu đó**; chưa ai trả lời thì hiện "–", không phải 0%.
- Phiên kết thúc sớm: câu chưa chiếu tới không tính vào số liệu, có dòng ghi rõ.
- Không phải người tạo phiên, hoặc phiên chưa bắt đầu: 404.

## AC3 — Xuất Excel (`GET /api/gameshow/sessions/[id]/export`)

- Hai sheet "Xếp hạng" (mỗi người một dòng, mỗi câu một cột ghi phương án đã chọn kèm ✓/✗) và "Từng câu". Số liệu trùng với trang.
- 401 khi chưa đăng nhập, 403 khi không phải người tạo, 404 khi không có phiên hoặc phiên chưa bắt đầu.

## AC4 — Giao diện

- Điện thoại 375 px: trang không cuộn ngang (bảng rộng cuộn trong khung của nó). Chỉ có giao diện sáng: Limio đang tắt chế độ tối ở `app/layout.tsx`.

## AC5 — Vào phòng cùng lúc và phóng to mã QR (bổ sung 19/12/2026)

- Cả hội trường chung một mạng (một IP) vào cùng phút vẫn được: trần mỗi phút bằng sức chứa tối đa của phòng (300), tính riêng từng phòng.
- Ở phòng chờ, bấm mã QR thì mã hiện cỡ lớn kèm mã phòng và đường link; đóng bằng nút, bấm nền hoặc Esc.
- Đang toàn màn hình thì lớp phóng to vẫn hiện (gắn vào khung toàn màn hình, không gắn vào `body`).

## AC6 — Phòng 300 người trả lời cùng lúc (bổ sung 19/12/2026)

- Bảng điểm trong lúc trả lời được gộp, phát tối đa một lần mỗi 2 giây cho mỗi phòng, và lần phát cuối có đủ điểm của mọi người đã trả lời.
- Đo trên máy phát triển (3 tiến trình web, 300 người trả lời trong 10 giây): thời gian chờ p95 từ 6.230 ms xuống 67 ms, dữ liệu gửi mỗi câu từ 3,3 GB xuống 74 MB.
