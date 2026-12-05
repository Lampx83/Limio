# English Idioms: 6 thành ngữ một bài — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa khoá `english-idioms` trên prod sang đề cương 166 bài × 6 thành ngữ đã được thầy duyệt (05/12/2026), thêm ô tìm thành ngữ.

**Architecture:** Mỗi thành ngữ trên khoá thật là một khối trọn vẹn (mục `<h3>` với ảnh, âm thanh, nghĩa, ví dụ, hộp mẹo/nguồn, phim; cùng ba câu hỏi `lNN-sK`, `lNN-pK|tK`, `lNN-gK`). Tách các khối đó từ bản xuất khoá (`auto/export.ts`), ghép lại theo `syllabus/syllabus.json`, nhập thành chặng mới **đang ẩn**, soát, rồi một lệnh đổi hiển thị. Bài cũ chỉ ẩn.

**Tech Stack:** Python (tách, ghép, sinh chữ qua Qwen trên 232), tsx + `@feedbackme/core-lms` (nhập trên 224), Next.js (ô tìm).

**Spec:** `apps/web/scripts/content/english-idioms/syllabus/` (đề cương đã duyệt) và trang duyệt gửi thầy.

## Global Constraints

- Khoá 100% tiếng Anh. Không bịa nguồn gốc thành ngữ: hộp «Origin» chỉ đi theo khối cũ, cụm mới không có hộp này.
- Không xoá bài, quiz, lượt làm hay `LearningEvent`. Bài cũ đặt `isHidden`.
- Mã QR đã phát hành trong `apps/web/src/lib/bookLinks.ts` không xoá, không dùng lại cho nội dung khác.
- Sinh chữ, ảnh, âm thanh, phim chạy trên server; không chạy hàng loạt trên Mac.
- Câu ghi nguồn mới: «Danh mục thành ngữ được tổng hợp từ nhiều nguồn tham khảo, trong đó có chương trình *Topic Conversation for Idioms* của QQEnglish. Việc chọn, nhóm, sắp xếp, giải thích và câu hỏi do Limio thực hiện.» (bản tiếng Anh tương ứng trong bài mở đầu).

## Review Focus

1. Tên mục trên khoá thật lệch tên trong kho (dấu nháy cong, `one's`) → `harvest` dừng và liệt kê, không ghép nhầm khối.
2. Thành ngữ chưa có ảnh → không có thẻ `<img>` hỏng, giữ câu đúng/sai thay câu nhìn tranh.
3. Chạy lệnh nhập hai lần → không sinh chặng trùng.
4. Học viên đã làm bài cũ → lượt làm còn nguyên sau khi đổi.
5. Gõ tìm với dấu nháy thẳng hoặc cong, thiếu «a/the» → vẫn ra thành ngữ.

---

### Task 1: Tách khối theo thành ngữ

**Files:** Create `syllabus/harvest.py`, `syllabus/test_harvest.py`.

**Interfaces:** Produces `harvest(dump: dict, pool: list) -> dict[id, Block]`, `Block = {"name", "html" (mục không có số thứ tự), "meaning", "situation": Question, "check": Question (p hoặc t), "gap": Question}`; thiếu hay lệch tên → `ValueError` liệt kê.

- [ ] Test: dump mẫu 2 bài → đúng khối cho `l5-2`; tên lệch → `ValueError`; mục không ảnh → `check` là câu đúng/sai.
- [ ] Viết `harvest`, chạy `python3 -m unittest test_harvest`, chạy thử trên bản xuất thật: đủ 986 khối (996 trừ 10 cụm mới).
- [ ] Commit.

### Task 2: Chữ mới (10 cụm mới, chữ cấp bài, tên chặng)

**Files:** Create `syllabus/newtext.py`, `syllabus/newtext_rules.py`, `syllabus/test_newtext_rules.py`.

**Interfaces:** Produces `newtext.json = {"idioms": {id: {register, examples[2], tipKind, tip, situation, wrongSentence|rightSentence, isCorrect, why, gap, gapAnswer}}, "lessons": {n: {description, summary[2], speak, sample}}, "modules": {c: title}}`.

- [ ] Test luật: tình huống không chứa từ lõi của thành ngữ; câu điền có đúng một `____`; đáp án điền không dấu nháy; đủ 2 ví dụ có chứa thành ngữ.
- [ ] Viết, chạy trên 232, soát mắt 10 cụm mới. Commit.

### Task 3: Ghép bài, bài ôn, bài kiểm tra

**Files:** Create `syllabus/compose.py`, `syllabus/test_compose.py`.

**Interfaces:** Consumes `Block`, `newtext.json`, `syllabus.json`. Produces `compose(...) -> {"course": {...}, "modules": [{title, description, lessons: [{title, description, durationMin, contents: [html], summaryHtml, quiz}]}]}` theo định dạng `QuestionSpec` của `import-course.ts`.

- [ ] Test: bài có 6 mục đánh số 1–6, id `muc-K-slug`; quiz 19 câu (1 nối 6 cặp + 6×3); 33 chặng (32 × 5 bài, chặng cuối 6), mỗi chặng thêm 1 bài ôn; kiểm tra làm chủ sau bài 50, 100, 150, 166; không còn chữ «four idioms».
- [ ] Viết, ghép bản thật, đếm lại. Commit.

### Task 4: Nhập vào prod ở trạng thái ẩn, rồi đổi

**Files:** Create `syllabus/apply-syllabus.ts`, `syllabus/apply-plan.ts` + test vitest.

**Interfaces:** `--manifest f --backup dir [--dry-run]` nhập chặng mới đang ẩn, đánh dấu để chạy lại không trùng; `--swap` ẩn chặng cũ, mở chặng mới, chuyển bài mở đầu, sửa mô tả khoá; `--unswap` hoàn tác.

- [ ] Test hàm quyết định: đã nhập thì bỏ qua; `swap` chỉ khi đủ 33 chặng mới.
- [ ] Dry-run, nhập ẩn, soát bài 1, 40, một bài ôn trong trình duyệt (xem trước của giảng viên).
- [ ] Sửa `bookLinks.ts`: `ei1a–d` tới mục mới của bốn thành ngữ, `ei1`, `ei1q` về trang khoá; deploy; `--swap`. Commit.

### Task 5: Ô tìm thành ngữ trong khoá

**Files:** Create `apps/web/src/lib/courseFind.ts` + test, component ô tìm ở `app/learn/[slug]/`.

**Interfaces:** `headingIndex(lessons) -> {text, lessonId, anchor, lessonTitle}[]`; `findHeadings(index, q, limit = 20)`.

- [ ] Test: «apple of ones eye» và «the apple of one’s eye» cùng ra; chỉ bài đang hiện, không khoá.
- [ ] Viết, thử trên dev, chụp màn hình, PR, deploy.

### Task 6: Ảnh, phim, sách cho đề cương mới

- [ ] Sinh ảnh + âm thanh cho 10 cụm mới; ảnh còn thiếu của cụm cũ gắn vào bài mới theo mã thành ngữ (sửa `server/attach_loop.sh`).
- [ ] Bật lại tự chạy theo đề cương mới (thư tiến độ đếm theo bài mới).
- [ ] Kịch bản và phim nhà Rosie cho Bài 1 mới (6 thành ngữ + mở bài); phim cũ đi theo khối sang bài mới.
- [ ] Video giải thích tiếng Anh cho các bài mới qua Vidgen.
- [ ] Dựng lại sách mẫu theo Bài 1 mới, mã QR mới.
