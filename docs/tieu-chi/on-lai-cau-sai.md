# Ôn lại câu làm sai theo lịch

Học từ khoá luyện thi tiếng Pháp "Réussir" (thẻ "Ôn 20 câu đến hạn", nav có số đếm): câu từng làm sai không biến mất mà quay lại theo lịch cách quãng. Limio mới có lịch ôn cho flashcard từ vựng; câu sai trong Quiz và mini-test làm xong là hết.

## Phạm vi bản đầu

- **Có:** câu của Quiz (kể cả mini-test "Tự kiểm tra · …") mà học viên làm sai ở lượt đã nộp, thuộc khoá học viên đang ghi danh, thuộc dạng chấm tự động.
- **Dạng câu:** `mcq`, `true_false`, `fill_in`, `ordering`, `matching`, `numerical`, `drag_drop_fill`. Không gồm `essay`, `short_answer` (cần người chấm hoặc mẫu chấm) và `multi` (bộ chấm của Quiz chưa có nhánh cho dạng này, mọi câu `multi` đều bị chấm sai).
- **Chưa làm (ghi để sau):** câu sai trong Bài luyện (đề ẩn `Exam.ownerContentItemId`), câu của đề thi chính thức (không nên cho ôn lại đề thi), thẻ "Hôm nay" gom ôn + bài tiếp (bước 2), mục tiêu mỗi ngày (bước 3).
- **Không dùng BKT:** ôn lại là tự luyện tập, không phải bằng chứng mới về kỹ năng; không đụng `LearnerSkillState`, không cấp XP (giống flashcard).

## Quyết định thiết kế

1. Một bảng `QuestionReviewState` (học viên × câu hỏi) dùng đúng thuật toán `scheduleReview` của flashcard. Chấm tự động nên không có nút tự đánh giá: **sai → `again`, đúng → `good`**.
2. Hàng đợi được dựng **lười** từ `AnswerResponse`: mỗi lần mở trang ôn (hoặc tính số đếm), hệ thống nạp thêm câu mà **lần làm gần nhất** của học viên là sai và chưa có trạng thái. Không cần móc vào route nộp bài; dữ liệu cũ trong 30 ngày tự được nạp (không cần backfill riêng).
3. Hạn đầu tiên là **đầu ngày hôm sau** (giờ VN) của ngày nộp bài, giống quy ước flashcard.
4. Chấm lượt ôn do **máy chủ** làm (`core-lms`), đáp án đúng chỉ trả về sau khi học viên trả lời. `core-feedback` giữ lịch và phát event; `apps/web` nối hai bên (hai module không import nhau).
5. Mỗi lượt ôn phát `review.question.answered` trong cùng giao dịch với việc đổi lịch. Payload chỉ mang `questionId`, `quizId`, `correct`, `intervalDays`, `reviewId` — **không** mang câu trả lời của học viên.

## Tiêu chí nghiệm thu (Given–When–Then)

**AC1 — Câu sai vào hàng đợi.**
Given học viên nộp một lượt làm quiz có câu sai thuộc khoá đã ghi danh,
When mở trang ôn lần đầu,
Then câu đó có trạng thái `again` với hạn là đầu ngày hôm sau (VN), và không có hàng nào cho câu làm đúng.

**AC2 — Lần làm gần nhất quyết định.**
Given câu A sai ở lượt 1 nhưng đúng ở lượt 2 (lượt 2 mới hơn),
When nạp hàng đợi,
Then A không vào hàng đợi. Ngược lại, đúng rồi sai thì vào.

**AC3 — Chỉ dạng chấm tự động, chỉ khoá đã ghi danh, chỉ lượt đã nộp.**
Given câu essay/short_answer sai, hoặc lượt chưa nộp, hoặc khoá học viên không ghi danh, hoặc quiz không thuộc khoá nào, hoặc câu đã bị xoá,
When nạp hàng đợi,
Then không có hàng nào được tạo.

**AC4 — Nạp lặp lại không nhân đôi, không ghi đè lịch.**
Given đã có trạng thái cho câu A (đã ôn nhiều lần),
When nạp lại, hoặc học viên làm sai A lần nữa trong một lượt quiz mới,
Then vẫn một hàng cho A; lịch hiện có không bị đặt lại bởi việc nạp. (Sai lại trong quiz không tính là lượt ôn.)

**AC5 — Chỉ lấy câu đến hạn, tối đa 20 mỗi phiên.**
Given học viên có nhiều câu đến hạn và vài câu chưa đến hạn,
When lấy phiên ôn,
Then chỉ trả câu có hạn trước hết ngày hôm nay (giờ VN), sắp theo hạn tăng dần, tối đa 20; `dueCount` là tổng số đến hạn thật.

**AC6 — Trả lời đúng/sai đổi lịch đúng luật.**
Given câu đến hạn,
When học viên trả lời đúng,
Then `repetitions` +1 và khoảng ôn tăng theo `good`; khi trả lời sai thì về 1 ngày, `lapses` +1 nếu trước đó đã từng đúng.

**AC7 — Chấm do máy chủ, đáp án chỉ lộ sau khi trả lời.**
Given trang ôn đang hiện câu,
When tải câu hỏi,
Then payload không có `isCorrect` của phương án, không có `expected/tolerance/acceptedRegexes`; sau khi gửi đáp án, phản hồi mới có đáp án đúng và giải thích. Học viên không ghi danh khoá của câu thì bị từ chối.

**AC8 — Idempotent.**
Given gửi cùng `reviewId` hai lần (mất mạng, bấm đúp),
Then lịch và event chỉ áp một lần; lần hai trả `duplicate: true` cùng kết quả.

**AC9 — Event.**
Mỗi lượt ôn có đúng một event `review.question.answered` cùng giao dịch, `eventKey = review.question.answered:<userId>:<reviewId>`, payload không có câu trả lời.

**AC10 — Số đếm trên menu.**
Given học viên có n câu đến hạn,
Then mục "Ôn tập" ở menu học viên (luôn hiện, không có điều kiện) kèm số n; không hiện số khi n = 0. Số đếm chỉ ĐẾM (không nạp thêm) nên rẻ; câu mới sai được nạp ngay khi nộp bài (route nộp bài gọi `syncQuestionReviewQueue`, lỗi thì bỏ qua) hoặc khi mở trang Ôn tập.

**AC11 — Giao diện phiên ôn.**
Trang `/me/on-tap` hiện: tổng số đến hạn, từng câu một với ô trả lời đúng dạng (dùng lại ô nhập của quiz), nút "Kiểm tra" → hiện đúng/sai + đáp án + giải thích + "Câu tiếp theo", màn hoàn thành khi hết, trạng thái rỗng khi không có gì đến hạn. Dùng được trên mobile (1 cột). Câu có audio thì nghe lại được.

**AC12 — Riêng tư.**
Trạng thái nằm trong bản xuất dữ liệu cá nhân (`exportProfile`) và bị xoá cùng người dùng (cascade). Không có route nào trả trạng thái của người khác.

**AC13 — Chung lịch với ôn từ vựng.**
Trang "Lịch ôn tập" của khoá ngoại ngữ (`/language/lich-on-tap`) hiện câu làm sai cạnh thẻ từ vựng: khối "Hôm nay" có số câu đến hạn của khoá đó và nút "Ôn câu làm sai" (mở `/me/on-tap?course=<slug>`, chỉ câu của khoá); biểu đồ 7 ngày cộng thẻ và câu thành một số mỗi ngày, thanh có hai màu (xanh = thẻ, cam = câu) và chú thích hai màu khi có câu. Câu quá hạn tính vào hôm nay. Trang `/me/on-tap?course=<slug>` có liên kết ngược về lịch 7 ngày nếu khoá là khoá ngoại ngữ.

## Số đo (sau khi chạy thật)

- Tỉ lệ học viên có câu đến hạn mở trang ôn trong 3 ngày.
- Tỉ lệ đúng ở lượt ôn lần 2, lần 3 (mong tăng dần).
