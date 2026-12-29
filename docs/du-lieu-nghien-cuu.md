# Dữ liệu đo lường của Limio

Dùng để vận hành, cải tiến sản phẩm và (khi có đủ điều kiện ở mục 7) nghiên cứu. Tài liệu này là từ điển dữ liệu: đổi cách đo thì sửa ở đây trước.

## 1. Bật và tắt

`RESEARCH_LOG_ENABLED=true` trong `.env.prod` mới ghi. Mặc định tắt. Hiện chỉ dự kiến bật ở limio.vn; limio.hust.edu.vn dùng cùng mã nhưng không bật.

Tắt nhanh: để trống biến rồi `$COMPOSE up -d web`. Khi tắt: không ghi `AiCallLog`, các cột đo của `OralExamTurn` để trống, sự kiện chấm vấn đáp như cũ, ô điểm vấn đáp điền sẵn điểm AI như cũ, `dq-check` bỏ qua.

## 2. Bảng và trường

| Nơi lưu | Dùng để | Ghi chú |
|---|---|---|
| `LearningEvent` | Mọi hành vi học, chỉ ghi thêm | Có từ đầu, không đổi nghĩa |
| `AiCallLog` | Từng lượt gọi AI, kể cả lượt lỗi | Mới. Không có nội dung |
| `AiUsageLog` | Số token gộp theo ngày, tính hạn mức và ví | Có từ trước, giữ nguyên |
| `OralExamTurn` | Từng lượt hỏi đáp vấn đáp | Thêm sáu cột đo |
| `OralExamEvaluation` | Điểm AI và điểm giảng viên hiện tại | Giữ nguyên. Lịch sử nằm ở sự kiện |
| `DataQualityReport` | Báo cáo `dq-check` hằng ngày | Mới. Chỉ số gộp |

### `AiCallLog`

| Trường | Nghĩa |
|---|---|
| `occurredAt` | Lúc ghi, tức lúc nhận xong phản hồi |
| `userId` | Người bấm, lấy từ phiên đăng nhập. Trống = máy chạy nền |
| `feature` | Tính năng, xem mục 3 |
| `kind` | `chat`, `embedding` (tìm theo nghĩa), `stt` (tiếng thành chữ), `tts` (đọc thành tiếng), `other` |
| `provider` | `self_hosted` hoặc `openai` |
| `modelRequested`, `modelServed` | Mô hình đã xin và mô hình máy chủ báo đã trả lời. `stt` và `tts` không báo mô hình đã trả lời nên `modelServed` trống. Dịch vụ đọc của NEU không có tham số mô hình nên `modelRequested` ghi giọng, dạng `voice:<tên giọng>`. `dq-check` chỉ đếm thiếu mô hình ở `chat` và `embedding` |
| `promptVersion` | Phiên bản lời đề. Có ở vấn đáp, chấm câu tự luận trong bài thi và chấm bài tập; tính năng khác để trống |
| `fallback` | `true` = tầng dự phòng đã chạy thay tầng chính. Trống = tính năng không có tầng dự phòng, hoặc tầng chính đã chạy |
| `tokensInput`, `tokensOutput` | Theo máy chủ báo. Trống = không báo |
| `latencyMs` | Từ lúc gọi tới khi nhận hết phản hồi, gồm cả chờ hàng đợi và thử lại |
| `status` | `ok`, `error`, `aborted` (người dùng bỏ giữa chừng) |
| `httpStatus`, `errorCode` | Mã HTTP; `http_<mã>` hoặc tên lớp lỗi. Không ghi thông điệp lỗi vì có thể chứa nội dung |
| `refType`, `refId` | Bản ghi gốc, vd `exam_attempt` |

Một lần thử lại bên trong client không thành một dòng riêng: mỗi dòng là một lượt gọi trọn vẹn.

### Cột đo của `OralExamTurn`

| Cột | Lượt | Nghĩa |
|---|---|---|
| `inputMode` | sinh viên | `spoken` = nói rồi máy chuyển thành chữ, `typed` = gõ |
| `modelRequested`, `modelServed` | giám khảo | Như trên |
| `fallback` | giám khảo | `true` = câu kết soạn sẵn thay lời AI |
| `latencyMs` | giám khảo | Thời gian AI viết xong câu trả lời, không gồm tìm tài liệu và đọc thành tiếng |
| `promptVersion` | giám khảo | Phiên bản lời đề |

Trống nghĩa là không đo, không phải là "không". Mọi lượt trước ngày bật đều trống. Lượt AI hỏng không sinh ra dòng nào ở `OralExamTurn`; tìm ở `AiCallLog` với `refType = exam_attempt`.

### Chấm vấn đáp

- `exam.oral_evaluation.generated`: AI đề xuất điểm. Thêm `modelRequested`, `modelServed`, `promptVersion`.
- `exam.oral_evaluation.ai_score_viewed` (mới): giảng viên thấy điểm AI trên mẫu chấm. Ghi một lần cho mỗi cặp người chấm và điểm AI. Danh sách bài thi cũng hiện điểm AI nhưng không ghi sự kiện này, nên thiếu sự kiện **không** chứng minh giảng viên chưa biết điểm AI.
- `exam.oral_evaluation.graded`: mỗi lần chốt là một sự kiện, lần sau không đè lần trước. Thêm:

| Trường | Nghĩa |
|---|---|
| `scoreSource` | `used_ai` = bấm "Dùng điểm AI" và giữ nguyên; `edited_ai` = bấm rồi sửa; `typed` = tự nhập; `bulk_ai` = nút chốt hàng loạt theo điểm AI |
| `aiScoreAtDecision` | Điểm AI lúc chốt |
| `previousScore` | Điểm giảng viên trước lần chốt này |
| `notesSource` | `ai_summary` = ghi chú trùng nguyên văn tóm tắt của AI; `other` = khác, kể cả sửa từ tóm tắt; `none` = không ghi chú |
| `batchId` | Mã của một lần bấm chốt hàng loạt; chỉ có khi `scoreSource` là `bulk_ai` |
| `aiScoreShownAt`, `aiScoreUsedAt` | Giờ thấy điểm AI trên mẫu chấm và giờ bấm nút, theo đồng hồ trình duyệt |

`status` giữ nghĩa cũ: `approved` khi hai điểm bằng nhau, `overridden` khi khác. `approved` không có nghĩa là giảng viên đã tự chấm độc lập.

**Dữ liệu trước ngày bật:** 57 lượt có hai điểm trùng khít. 44 lượt là chốt hàng loạt ngày 30/11/2026 (21 lượt trong 0,3 giây, 23 lượt trong 0,4 giây). 13 lượt còn lại chấm trên mẫu có ô điền sẵn điểm AI. Không dùng 57 lượt này để đo độ khớp giữa AI và giảng viên.

## 3. Tên tính năng (`feature`)

`oral_exam.turn`, `oral_exam.grade`, `oral_exam.embed_material`, `oral_preview.turn`, `van_dap.plan`, `exam_essay.suggest_grade`, `assignment.suggest_grade`, `assignment.writing_feedback`, `assignment.speaking_feedback`, `ai_tutor.chat`, `instructor_assistant.chat`, `class_notes.draft`, `practice.{read_aloud,freechat,voice,roleplay,essay_feedback}`, `practice_preview.{freechat,voice}`, `idioms.{talk,own_sentence}`, `authoring.{generate_questions,extract_questions,import_questions,extract_vocab,suggest_skills,suggest_activities,question_feedback}`, `lesson_writer.{outline,objectives,write,edit_block,edit_section,format}`, `live.{outline,outline_revise,slides,slide_edit,slide_chat,chart_from_image,import_pptx}`, `course_factory.{outline,produce}`, `admin.ai_check`.

Thêm đường gọi AI mới thì `getOpenaiClient` và `createOpenaiClient` bắt buộc khai `feature` và `userId`.

## 4. Phân loại `traffic` và `is_exam`

Suy ra lúc đọc (`packages/core-lms/src/research/traffic.ts`), không lưu cột nào, nên áp được cho cả dữ liệu cũ.

| `traffic` | Luật, xét từ trên xuống |
|---|---|
| `test` | Email thuộc tên miền thử hoặc demo, hoặc tài khoản đã xoá |
| `load` | Email bắt đầu bằng `loadtest` (quy ước; ngày 29/12/2026 chưa có tài khoản nào) |
| `staff` | Có vai khác `learner`, hoặc đang dạy một khoá |
| `real` | Còn lại |

`is_exam` = sự kiện `exam.*`, trừ `exam.practice.*` (bài luyện tập).

Giới hạn: giảng viên tự đăng ký cũng là `staff`; nhân sự dùng tài khoản chỉ có vai `learner` sẽ thành `real`; thí sinh vào bằng mã được xét theo email họ tự khai.

## 5. Phễu người học

Người đăng ký từ 37 đến 7 ngày trước, mỗi người được theo dõi đúng 7 ngày đầu, chỉ tính `real`.

| Bước | Nghĩa |
|---|---|
| `signedUp` | Tạo tài khoản |
| `enrolled` | Có ghi danh |
| `firstActivity` | Có sự kiện `lesson.*`, `quiz.*` hoặc `exam.practice.*` |
| `returnedLaterDay` | Có hoạt động đó ở ít nhất hai ngày khác nhau, theo giờ Việt Nam |

`examOnly` = có sự kiện thi mà không có hoạt động học nào trong 7 ngày đó. `others` = còn lại. Các bước đếm độc lập, có bài học thử không cần ghi danh nên `firstActivity` có thể lớn hơn `enrolled`.

## 6. `dq-check`

Chạy 6 giờ 50 hằng ngày (`docker/cron/crontab`), hoặc gọi tay `GET /api/cron/dq-check` với `CRON_SECRET`. Bản mới nhất:

```sql
SELECT "createdAt", report FROM "DataQualityReport" ORDER BY "createdAt" DESC LIMIT 1;
```

Nên xem: `learningEvents.silentTypes` (loại thường có từ 5 sự kiện mỗi ngày mà 24 giờ qua bằng 0), `learningEvents.duplicates`, `aiCalls.missingModelRequested`, `aiCalls.okWithoutModelServed` (`stt` và `tts` luôn góp vào số này), `aiCalls.errors`, `oralTurns.examinerWithoutModel`, `writeErrors` (`null` = không đọc được Redis).

## 7. Điều kiện dùng cho nghiên cứu

- Chưa có thông báo nghiên cứu nào được đăng, nên `consent.version = null`: dữ liệu mới chỉ dùng để vận hành và cải tiến.
- Limio **không lưu ngày sinh**, nên không lọc được người dưới 18 tuổi. Phải giải quyết việc này trước khi xuất dữ liệu cho nghiên cứu.
- Không nối người dùng với hệ thống khác: `pid = null`, `pid_status = key_missing`.
- Chưa có lệnh xuất. Khi làm: chạy trên máy chủ, mã người dùng là HMAC với khoá riêng của Limio, không có tên, email, mã sinh viên, và bỏ người từ chối.

Ánh xạ sang `research_events`:

| `research_events` | `LearningEvent` | `AiCallLog` |
|---|---|---|
| `event_id` | `id` | `ai-` + `id` |
| `event_type` | `eventType` | `ai.call` |
| `occurred_at`, `received_at` | `occurredAt` | `occurredAt` |
| `emitter` | `server` | `server` |
| `object` | id trong `payload` | `refType`, `refId` |
| `context.traffic`, `context.is_exam` | mục 4 | mục 4; `is_exam` khi `feature` là `oral_exam.turn` |
| `payload` | `payload` | mô hình, token, độ trễ, trạng thái |

## 8. Quyền riêng tư và lưu giữ

- Không ghi thêm âm thanh, ảnh, vị trí, IP, chuỗi trình duyệt hay nội dung hội thoại.
- Không tự xoá theo thời gian. Xoá tài khoản thì dòng `AiCallLog` trỏ tới tài khoản đã ẩn danh; xoá hẳn dòng `User` thì `userId` thành trống.
- Ghi hỏng không làm hỏng thao tác của người dùng: ghi không chờ, lỗi chỉ được đếm.

## 9. Phiên bản lời đề

| Phiên bản | Từ ngày | Thay đổi |
|---|---|---|
| `oral-examiner-1` | 29/12/2026 | Bản đang chạy khi bắt đầu đánh số |
| `oral-grading-1` | 29/12/2026 | Bản đang chạy khi bắt đầu đánh số |
| `essay-grading-2` | 29/12/2026 | Chấm câu tự luận trong bài thi. Câu nhắn người chấm được gỡ trước khi gửi bài cho AI; bài làm nằm giữa hai dấu có mã đổi mỗi lần; AI chỉ ra thêm câu nhắn thì gỡ và chấm lại một lần (hai lượt gọi). Đề xuất trước đó không ghi phiên bản |
| `assignment-grading-2` | 29/12/2026 | Chấm bài tập, thay đổi như trên |

Câu bị nghi là lời nhắn người chấm nằm ở `suspectedInstruction` của `ExamAnswerAiSuggestion` và `AssignmentAiGradeSuggestion`. Có chữ = bài không vào chốt hàng loạt, giảng viên tự xem và cho điểm. Trống ở đề xuất cũ nghĩa là lúc đó chưa đo, không phải là không có.

Đổi lời đề thì tăng số và thêm dòng ở đây; `promptVersion.test.ts`, `gradingPromptVersion.test.ts` và `examEssayAiSuggest.test.ts` đỏ khi quên.
