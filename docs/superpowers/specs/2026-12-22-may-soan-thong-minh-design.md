# Máy soạn khoá: tự soát, chạy song song

Yêu cầu của thầy Lâm (22/12/2026): hệ thống thông minh hơn, học liệu tốt hơn, phần tạo giáo trình gọn, đủ, dùng hết GPU của Vidgen và LLM trên 232.
Nền sẵn có: [Tạo khoá trên web](2026-12-11-tao-khoa-tren-web-design.md).

## Trước đây

- Chưa khoá nào làm qua «Tạo khoá trên web» (0 việc trong `ProductionJob`).
- Máy vẽ tắt mà trang chỉ ghi «Chờ máy»: worker không đọc được tệp khoá.
- AI chỉ đọc 30.000 chữ cái đầu của tài liệu, cho mọi bài.
- Viết một lượt, không ai soát. Mỗi lúc một việc chữ, một tranh; LLM trên 232 nhận 16 yêu cầu song song mà trung bình chỉ dùng khoảng 5.
- Lượng AI trừ vào ví tháng của chủ khoá (khoảng 1 triệu token), một khoá vài chục bài là cạn.

## Cách làm

| Phần | Cách làm | Tệp |
|---|---|---|
| Tài liệu | Dàn bài: chia khúc, đọc song song, ghép đề mục. Từng bài: chọn đoạn hợp tên bài và đúng quãng trong sách | `source.ts` |
| Dàn bài | AI tự ghi số bài cần có; code đếm lại, dư quá 25% thì soạn lại với số chương, số bài khoá cứng trong định dạng trả lời | `writer.ts` |
| Bài đọc | Viết, soát, sửa; tối đa hai vòng, soát cả bản đã sửa. Lời chê phải trích nguyên văn chỗ sai và tự kiểm lại rồi mới chốt; code bỏ lời chê không khớp chữ trong bài | `writer.ts` |
| Bài tập | Lượt AI khác làm bài mà không thấy đáp án; làm ra khác đáp án hoặc thấy mơ hồ thì bỏ câu, viết bù. Xáo thứ tự lựa chọn | `writer.ts` |
| Thẻ ôn | Món mới; chỉ giữ thuật ngữ có trong bài | `writer.ts` |
| Tranh | AI nhìn tranh, trả lời ba câu hẹp (có chữ, thân thể hỏng, khác hẳn cảnh); hai lần nhìn đều thấy lỗi thì vẽ lại, tối đa ba bản | `machines.ts` |
| Song song | Chữ 4 việc, tranh 6, giọng 1. Không lấy hết LLM vì trợ giảng của người học dùng chung | `producer.ts` |
| Chi phí AI | Vẫn ghi nhật ký và chịu trần ngày toàn hệ thống, không trừ ví cá nhân | `ai.ts` |
| Thao tác | Tự soạn dàn bài khi mở trang, tích sẵn bốn món, bấm làm là chạy | `admin/tao-khoa` |

## Đã cân nhắc và bỏ

- Tìm đoạn bằng embedding: cần thêm bảng và bước nạp; chọn theo từ khoá và vị trí đủ cho tài liệu một cuốn.
- Cờ `clear: true/false` ở bước soát câu hỏi: Qwen luôn trả `false` dù câu rõ. Đổi sang câu chữ, để trống là ổn.
- Cho người soát tự đề xuất nội dung còn thiếu: nó đòi ví dụ mà tài liệu không có, bản sửa liền bịa tên. Ở khoá không có tài liệu, nó coi số trong ví dụ tự đặt là bịa và bắt xoá luôn ví dụ.
- Bảo AI «gộp bớt bài»: yêu cầu 12 bài vẫn ra 26 sau hai lượt.
- Hỏi máy soát tranh một câu mở «có lỗi gì không»: chê oan 4 trên 10 tranh Idioms đã duyệt. Ba câu hẹp thì không chê oan tranh nào (18 lượt), bắt đúng tranh có chữ và sai cảnh, nhưng bỏ sót tranh có đuôi chó mọc rời.

## Chưa làm

Phim, bài hát, đề thi, trang giới thiệu chưa có máy chung, vẫn chạy bằng script riêng của từng giáo trình. Bước soát là AI nên còn sót và có lúc chê sai; người duyệt vẫn phải đọc bài mẫu.
