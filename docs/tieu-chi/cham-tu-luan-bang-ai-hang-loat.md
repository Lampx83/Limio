# Chấm câu tự luận trong đề thi bằng AI hàng loạt + nhập rubric ở trang chấm — tiêu chí nghiệm thu

Trạng thái: **đã duyệt và làm xong (02/12/2026)**, chưa commit. Cùng khuôn với `docs/tieu-chi/cham-bai-tap-bang-ai-hang-loat.md` (bài tập) và `docs/tieu-chi/cham-van-dap-bang-ai-hang-loat.md` (vấn đáp); rút kinh nghiệm từ sự cố chấm vấn đáp 28/11/2026 (xem mục "Bài học đã áp dụng").

## Bối cảnh

Ở trang `/instructor/courses/[id]/exams/[examId]/grading` của một đề thi viết, câu tự luận (`ExamQuestion.type = essay`) chờ chấm tay được liệt kê thành **từng thẻ**, mỗi thẻ có nút "Gợi ý chấm" cho **một** bài (`/api/exam-answers/[id]/suggest-grade`). Lớp 40 sinh viên × 3 câu tự luận là 120 lần bấm, mỗi lần chờ AI.

Rubric của câu tự luận đã có sẵn (`ExamQuestion.config.rubric`, tối đa 5.000 ký tự) nhưng **chỉ nhập được trong trình soạn từng câu hỏi**; trang chấm chỉ hiện lại ở khối thu gọn "Rubric chấm". Gợi ý hiện tại **không được lưu** (tải lại trang là mất), không có lô, không có ước lượng token, nên giảng viên không biết hết ví giữa chừng.

Mục tiêu: ở ngay trang chấm, thầy/cô **nhập hoặc sửa rubric từng câu tự luận**, rồi bấm **một nút** để AI đề xuất điểm cho mọi bài tự luận chờ chấm của cả đề, rà lại rồi mới chốt. Giữ nguyên nguyên tắc: AI chỉ đề xuất, **không tự chốt, không đổi điểm đã chốt**.

## Phạm vi

- **Có:** câu `essay` của đề thi viết (`Exam.kind` khác `oral`), trong mọi dạng đề (đề trong khoá, đề độc lập, ca/phòng thi). Rubric là **văn bản tự do** (người dùng đã chọn 02/12/2026).
- **Chưa:** rubric có tiêu chí và điểm thành phần (làm sau nếu cần); câu `short_answer` (vẫn chấm tay/đối chiếu đáp án như cũ, nút "Gợi ý chấm" từng bài của nó giữ nguyên); đề vấn đáp (đã có); người chấm theo phòng (room grader) dùng lô — họ vẫn chấm tay và dùng nút "Gợi ý chấm" từng bài như hiện nay.

## Điều đã có sẵn, nên không làm lại

- Chốt điểm đi qua `gradeManualExamAnswer` (core-lms): kiểm quyền, cập nhật `manualScore`, `needsGrading = false`, ghi `ExamGradeHistory`, tính lại điểm lượt thi, phát sự kiện. Chốt hàng loạt **gọi lại đúng hàm này**.
- Gọi AI chấm một bài đã có ở `suggest-grade` (prompt, kẹp điểm 0–tối đa, `assertWithinCaps`, `recordAiUsage`). Nút từng bài và lô sẽ **cùng đi qua một hàm dùng chung** trong `apps/web/src/lib/` (như `assignmentAiSuggest.ts`), không có đường chấm AI thứ hai.
- Khung lô (bảng lô + con trỏ tiến độ + chạy nền tuần tự + dừng sạch khi hết ví + `fitTargetsToBudget` + chỉ một lô `running` mỗi đích qua chỉ mục duy nhất từng phần) đã làm cho bài tập và vấn đáp; dùng lại theo cùng mẫu.

## Quyết định thiết kế (đề xuất, chờ duyệt)

1. **Bảng lô riêng** `ExamAiGradeBatch` (theo `examId`, tuỳ chọn `questionId`) và **bảng lưu đề xuất** `ExamAnswerAiSuggestion` (một dòng mỗi `ExamAnswer`: điểm đề xuất, lý do, hàm băm rubric lúc chấm, model, token). Không thêm cột vào `ExamAnswer` (bảng nóng của lúc đang thi). FK `onDelete: Cascade` theo bài làm. Cần migration.
2. **Rubric nhập ở trang chấm, lưu vào `config.rubric` hiện có** — một nguồn duy nhất, trình soạn câu hỏi và trang chấm cùng đọc/ghi. Hàm mới `setEssayRubric` chỉ đổi `config.rubric` (giữ nguyên phần còn lại của `config`), không đòi đề ở trạng thái nháp.
3. **Biết rubric đã đổi:** mỗi đề xuất lưu hàm băm rubric lúc chấm; nếu rubric hiện tại khác thì đề xuất đó được đánh dấu "chấm theo rubric cũ" và có nút chạy lại. (Phần vấn đáp chưa làm được việc này.)
4. **Chốt hàng loạt** ghi **điểm và lý do ngắn của AI vào ô nhận xét** (`ExamAnswer.comment`, sinh viên thấy khi xem lại bài), có hộp xác nhận nói rõ điều đó — giống phần vấn đáp. Phương án khác: chỉ ghi điểm, bỏ trống nhận xét.
5. **Điểm đề xuất** kẹp trong 0–điểm tối đa của câu, giữ một chữ số thập phân; AI trả sai khuôn thì tính là lỗi của bài đó, không phải đề xuất.
6. **Sự kiện** `grading.exam_batch.started`, `grading.exam_batch.completed` (payload chỉ id và số đếm, không mang bài làm, điểm hay lý do); nhóm tiền tố `grading.` đã có trong `NON_LEARNER_ACTIVITY_PREFIXES`.

## Tiêu chí (Given – When – Then)

### AC1. Nhập rubric ở trang chấm
- Given đề thi viết có ít nhất một câu `essay`, When giảng viên (qua `assertCanEditExam`) mở trang chấm, Then thấy khối **"Rubric chấm"** liệt kê từng câu tự luận: số câu, đoạn đầu đề bài, điểm tối đa, ô nhập rubric (văn bản, tối đa 5.000 ký tự, có đếm chữ) và trạng thái "Chưa có rubric" / "Đã có rubric".
- Given sửa rubric của một câu rồi bấm "Lưu rubric", Then `config.rubric` của câu đó đổi, các trường khác của `config` (số từ tối thiểu, v.v.) và đề bài giữ nguyên; trình soạn câu hỏi hiện đúng rubric mới.
- Given đề đã có bài nộp hoặc đã đóng, When sửa rubric, Then vẫn được (rubric không đổi điểm đã chấm); đề `archived` thì không sửa được, báo rõ.
- Given người không có quyền sửa đề (kể cả người chấm theo phòng), Then không thấy khối này và API trả 403.
- Given rubric bỏ trống, Then vẫn chấm AI được nhưng hộp xác nhận cảnh báo "Chưa có rubric: AI chấm theo đề bài".

### AC2. Nút chạy cả đề và ước lượng chi phí
- Given đề có n bài tự luận chờ chấm chưa có đề xuất, When mở trang chấm, Then thấy nút "Gợi ý điểm bằng AI cho n bài tự luận chưa chấm" trong khung "✨ Gợi ý điểm tự luận bằng AI cho cả đề".
- Given bấm nút, Then hộp xác nhận hiện số bài, **ước lượng token** (theo độ dài thật của bài làm + đề + rubric + phần AI viết ra) và **số dư ví** của người bấm; có ô chọn **một câu** hoặc "Tất cả câu tự luận".
- Given ví không đủ cho cả n bài, Then báo "ví đủ khoảng k/n bài" và chạy k bài đầu theo thứ tự nộp, không chạy rồi dừng giữa chừng.
- Given đề có n = 0 bài chờ nhưng đã có đề xuất, Then **khung vẫn hiện** (không được ẩn) với nút "Chấm lại m bài đã có đề xuất" (xem AC5).

### AC3. Chạy và tiến độ
- Mỗi bài đi qua hàm AI dùng chung (cùng đường với nút "Gợi ý chấm" từng bài), không sao chép logic.
- Chạy nền, **tuần tự**; đóng trang vẫn chạy (inline khi dev, BullMQ ở production theo `AI_GRADE_BATCH_MODE`, hàng đợi riêng `exam-ai-grade-batch` có worker riêng). Thấy "đã xong x/n, lỗi y" và nút "Dừng" (bài đang chạy xong rồi dừng).
- Đã có lô `running` của đề này thì bấm lại bị từ chối "đang chạy".

### AC4. Bài nào được chạy
- Chỉ bài `essay` có `needsGrading = true` (chưa chốt). Bài đã có `manualScore` **không bao giờ** bị chạy.
- Bài đã có đề xuất bị bỏ qua, trừ khi chạy lại (AC5).
- Bài bỏ trống (không có chữ) ghi "chưa gợi ý được: học viên không trả lời", không gọi AI, không trừ ví, điểm đề xuất không tự điền 0.
- Lượt đang làm dở không vào lô.
- Lô chọn bài bằng truy vấn riêng, **không dùng `listPendingExamGrades`** (hàm đó chỉ trả tối đa 100 bài); đề lớn vẫn chạy đủ mọi bài. Trang chấm có thêm bộ lọc theo câu (`?cau=`) và "Chỉ bài có đề xuất AI" (`?deXuat=1`) để người chấm tới đúng nhóm bài cần xem.

### AC5. Đề xuất được lưu, biết rubric cũ, chạy lại
- Sau khi một bài chạy xong, `manualScore`, `comment`, `needsGrading`, `gradedAt`, `graderId` và điểm lượt thi **giữ nguyên**; sinh viên không thấy đề xuất.
- Thẻ bài làm hiện đề xuất (điểm, lý do) và điền sẵn ô điểm; chốt vẫn bằng nút "Lưu điểm" hiện có.
- Given rubric của một câu đã đổi sau lần AI chấm, Then các đề xuất của câu đó hiện nhãn "Chấm theo rubric cũ" và khung có nút **"Chấm lại n bài (sau khi sửa rubric)"**; bấm thì hộp xác nhận tự tích chạy lại cả bài đã có đề xuất. Bài đã chốt điểm vẫn không chạy (muốn chấm lại thì mở bài, dùng nút "Gợi ý chấm" từng bài).
- Danh sách có bộ lọc "Chỉ bài có đề xuất AI" và lọc theo từng câu.

### AC6. Chốt nhanh nhưng có kiểm soát
- Given có đề xuất, When tích nhiều bài rồi bấm "Chốt theo đề xuất AI cho m bài", Then hộp xác nhận nêu rõ sẽ **ghi điểm thật và nhận xét sinh viên sẽ thấy**; chỉ chạy khi xác nhận.
- Chốt đi qua `gradeManualExamAnswer` (cùng kiểm quyền, `ExamGradeHistory`, cập nhật điểm lượt, sự kiện). Bài đã chốt, chưa có đề xuất, hoặc có đề xuất theo rubric cũ (`stale_rubric`) bị bỏ qua và nêu ở kết quả.
- Không có chế độ "AI chấm và chốt luôn".

### AC7. Lỗi, ví, hạn mức
- Hết ví (`no_token_budget`), vượt trần hệ thống, `rate_limited`, chưa cấu hình AI: lô **dừng sạch**, giữ các đề xuất đã có, báo tiếng Việt, chạy tiếp được sau khi nạp.
- Lỗi một bài không làm dừng cả lô: ghi lỗi, đi tiếp, liệt kê cuối kèm nút chạy lại các bài lỗi.
- Token tính vào ví của giảng viên bấm nút, ghi `AiUsageLog`, **kể cả bài AI trả sai khuôn**.

### AC8. Quyền, riêng tư, sự kiện
- Chỉ người qua `assertCanEditExam` tạo/dừng/xem lô và lưu rubric; người khác 403. Sinh viên không đọc được đề xuất qua API nào.
- Phát `grading.exam_batch.started` / `.completed` với payload chỉ id, số đếm, token.
- `deleteUser` xoá lô do người đó bấm; đề xuất theo bài làm nên đi theo cascade và export dữ liệu cá nhân (kiểm bằng test).

### AC9. Kiểm thử bắt buộc
- Hàm thuần: chọn bài (bỏ đã chốt, bỏ đã có đề xuất, bỏ bài trống, lọc theo câu), ước lượng token, số bài vừa ví, so hàm băm rubric.
- Hàm đọc phản hồi AI: JSON đầy đủ; **JSON bị cắt** thì lấy lại điểm/lý do, không lưu JSON thô làm lý do; điểm ngoài khoảng bị kẹp.
- Runner: dừng sạch khi hết ví, lỗi một bài không dừng lô, **không bao giờ ghi `manualScore`/`needsGrading`**.
- Route: 403 người ngoài, 409 khi đã có lô chạy, chốt hàng loạt qua `gradeManualExamAnswer`.
- `setEssayRubric`: chỉ đổi `config.rubric`, từ chối câu không phải `essay`, từ chối đề `archived`.
- Cập nhật `GIAO-DIEN.md` và mục tương ứng trong `teacherAssistantGuide.ts` (CLAUDE.md §4.9); test `teacherAssistantFreshness` xanh; thêm đoạn vào CLAUDE.md §4.2.

## Bài học đã áp dụng (sự cố 28/11–01/12/2026)

- Trần đầu ra của lời gọi AI chấm phải đủ chứa JSON điểm + lý do (không dùng trần 500 token của lượt hỏi giám khảo).
- Không bao giờ lưu khối JSON hỏng làm nhận xét/lý do (nó từng bị điền thẳng vào ô ghi chú sinh viên).
- Khung chạy lô **không được ẩn** khi mọi bài đã có đề xuất, nếu không sửa rubric xong sẽ không còn lối chấm lại.
- Tính token cả cho lần AI trả sai khuôn.

## Ngoài phạm vi / chưa làm

- Rubric có tiêu chí và điểm thành phần; chấm theo tiêu chí.
- Người chấm theo phòng dùng lô; câu `short_answer` dùng lô; vấn đáp (đã có).
- Chế độ AI tự chốt điểm; hiệu chuẩn độ lệch giữa AI và giảng viên.
