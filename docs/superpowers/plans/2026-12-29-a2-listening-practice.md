# A2 Listening Practice, đợt 1 (Bài 1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Người dùng duyệt thiết kế và yêu cầu làm Bài 1 ngày 29/12/2026; thực hiện trực tiếp trong phiên.

**Goal:** Sinh viên đi hết Bài 1 (Pre → While → Post) và nhận 1–2 chiến lược nghe do quy tắc chọn, AI viết lời.

**Architecture:** Một `ContentItem` loại `listening_lesson` chứa cả bài (payload JSON có đáp án, chỉ máy chủ đọc). Một dòng `ListeningProgress` cho mỗi người × khối. `core-lms` giữ bài làm và chấm; `core-feedback` chọn chiến lược và viết lời; `apps/web` nối hai bên.

**Khác thiết kế §6:** không dùng `exam_practice` cho While. Năm chế độ mới (đáp án lần hai, ô trống tính sai, khoá lời thoại, chỉ ghi âm, chấm nới) sẽ phải chen vào bộ máy đang phục vụ các khoá khác. Đổi lại: chưa có trình soạn trong giao diện, nội dung nhập bằng tệp.

**Spec:** docs/superpowers/specs/2026-12-29-a2-listening-practice-design.md

## Global Constraints
- 6 loại thông tin: `number`, `spelling`, `datetime`, `person`, `thing`, `idea`. 16 chiến lược CL1–CL16, điểm và ngưỡng đúng §5.3.
- Kiểm tra form lần 1 chỉ trả đúng/sai; đáp án và lời thoại chỉ rời máy chủ khi form đã chốt (đúng hết, kiểm tra lần 2, hoặc bấm "Xem đáp án").
- Sự kiện chỉ mang id, mã, số đếm. Bản ghi âm ở kho `private`, khoá `practice-answers/<progressId>/…`.
- AI tối đa 20 giây; mọi lỗi rơi về câu soạn sẵn. Tạo lại tối đa 3 lần mỗi bài.
- Đã xong = Pre + Post + form, shadowing, dictation của cả 6 hội thoại.

## Review Focus
1. Ô để trống hoặc "không nghe được": tính sai, không chặn đường đi tiếp.
2. Số điện thoại có/không khoảng trắng, dấu nháy cong, `What is`/`What's`: đều đúng.
3. Hai yêu cầu kiểm tra gửi gần như cùng lúc (bấm đúp): kết quả lần đầu không bị ghi đè.
4. Không có micro: vẫn hoàn thành được shadowing.
5. AI trả chiến lược lạ, số bịa hoặc treo: hiện câu soạn sẵn.

## Tasks
- [ ] **1. Bộ quy tắc** — `shared-types/src/listening.ts` (mã lựa chọn, kiểu), `core-feedback/src/listening/{catalog,rules}.ts`; `chooseStrategies(evidence): ListeningDecision`. Test: từng dòng bảng §5.3, bằng điểm, không lặp suông, giữ điều tốt, không dấu hiệu, so dự đoán, mười phiếu mẫu.
- [ ] **2. Dữ liệu và chấm** — migration `ListeningProgress`, `ListeningAdvice`, `ContentType.listening_lesson`; `core-lms/src/courses/listening/{schema,grade,service}.ts`. Test: chấm nới, đáp án không lộ, chốt form, ô trống, quyền, hoàn thành, khoá sửa Post.
- [ ] **3. Viết lời** — `core-feedback/src/listening/{write,advice}.ts`. Test: hợp lệ, mã lạ, số bịa, quá giờ, dùng lại, giới hạn tạo lại, lớp đối chứng.
- [ ] **4. Riêng tư** — `deleteUser`, `exportProfile`.
- [ ] **5. API + giao diện** — `/api/listening/[contentId]/*`, `components/listening/*`, trang bài học, điều kiện hoàn thành.
- [ ] **6. Học liệu** — `scripts/import-listening.ts`, tệp Bài 1, ảnh tự vẽ; đối chiếu đáp án với lời thoại bằng máy.
- [ ] **7. Kiểm chứng** — typecheck, test, đi trọn Bài 1 trên máy tính và điện thoại, tắt AI.
