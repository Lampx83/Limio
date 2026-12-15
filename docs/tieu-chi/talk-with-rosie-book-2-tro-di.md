# «Talk with Rosie» và «Speak with Rosie» cho Lesson 6–177 của English Idioms

Lời thầy Lâm 15/12/2026: «các idioms của các book khác nếu chưa có gì thì triển khai làm luôn (trừ ảnh, phim cần GPU)». Book 1 (Lesson 1–5, mã 601–605) đã có hai thứ này từ trước; Lesson 6–177 (mã 606–777) làm theo đúng khuôn đó.

## Tiêu chí

1. Mọi bài «Lesson N · …» với N = 6..177 của khoá `english-idioms` trên limio.vn có một khối **Bài luyện «Talk with Rosie»** (`exam_practice`, **không bắt buộc**, một câu `essay` trò chuyện tự do `freechat`): Rosie là bé 9 tuổi vui vẻ, người học là hàng xóm thân thiện; tình huống nhỏ dùng được cả các thành ngữ của bài; `targets` mỗi cụm một mẫu («lend … a hand»); gợi ý (`ideas`), khung câu có chỗ trống (`frames`) và cụm gợi ý (`phrases`).
2. Cuối khối **«Try speaking, try writing»** của bài có dòng **«🎙️ Speak with Rosie»** dẫn tới `/talk/english-idioms/N` (phòng nói giọng nói). Phòng này có cho mọi N từ 1 đến 177 (`src/lib/talkRooms.ts`, dữ liệu Lesson 6+ ở `englishIdiomsTalkRooms.json` sinh từ đề cương; cụm của phòng = tên thẻ của bài).
3. Mỗi cụm mục tiêu được `phraseUsed` nhận khi người học nói tự nhiên (một câu mẫu trong `talk/talk-b2.said.json`); lời mở đầu, tình huống và gợi ý không nói hộ cụm; khung câu che đúng một từ chính của cụm và không hiện cụm nói về chết, say rượu, giết.
4. Không có chữ Việt trong khối; không có lời lẽ dễ sợ, bạo lực, lãng mạn hay thô tục trong tình huống, lời Rosie và gợi ý (`talk-b2.test.ts` quét bằng danh sách từ cấm).
5. Chạy lại không nhân đôi: bài đã có khối cùng tiêu đề thì bỏ qua khối, bài đã có dòng Speak with Rosie thì bỏ qua dòng. Chỉ **thêm** vào cuối khối «Try speaking, try writing», không viết lại cả khối (các phiên khác sửa hộp «Did you know?», «Read more», video ở khối khác); nội dung khối trước khi sửa chép ra thư mục sao lưu.
6. Chỉ limio.vn (224). Không có trên HUST. Book 1 không đổi.

## Đường đi

| Máy | Việc |
|---|---|
| 232 | `talk/gen_talk_b2.py` (Qwen): mỗi bài một lần gọi cho tình huống, lời Rosie, gợi ý, và sáu câu mẫu; máy tự suy mẫu khớp từ câu mẫu, khung câu từ câu mẫu, kiểm an toàn; một lượt Qwen soát lại nghĩa. Ra `talk-b2.json`, `talk-b2.said.json`, `talk-b2.review.json` (bài Qwen soát còn chê sau ba lượt, để người soát mẫu); bài không đạt sau 8 lượt ghi ở `talk-b2.fail.json` (không commit). |
| Mac | `talk-b2.test.ts` (khuôn Bài luyện, `phraseUsed` thật, an toàn), `talkRooms.test.ts`, `speak-line.test.ts`. Chạy: `cd apps/web && npx vitest run scripts/content/english-idioms/talk src/lib/talkRooms.test.ts`. |
| 224 | `talk/add-talk-b2.ts` trong container `idiom-attach`: `--backup /idiom-home/sao-luu-talk-1512 [--only 606] [--dry-run]`. |

Sinh lại dữ liệu phòng khi đề cương đổi: xem đầu `talkRooms.ts` (tệp JSON là `[số bài, tên, [cụm…]]` của Lesson 6+).
