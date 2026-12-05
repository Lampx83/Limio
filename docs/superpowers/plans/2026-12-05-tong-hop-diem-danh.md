# Trang tổng hợp điểm danh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (chủ dự án: "Duyệt, làm luôn").

**Goal:** Trang `/instructor/courses/[id]/diem-danh`: mỗi sinh viên một dòng, mỗi buổi một cột, lọc theo lớp.

**Architecture:** Hàm đọc mới `getCourseAttendanceOverview` (core-lms); công thức chuyên cần và điều kiện chọn buổi dùng chung với `getSectionAttendanceSummary`. Trang server gọi hàm đó, bảng là client component, phần tìm/sắp xếp là hàm thuần.

**Tech Stack:** Next.js 14 App Router, Prisma, vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-tong-hop-diem-danh-design.md`

## Global Constraints

- Làm thẳng trên `main`; **không commit, không push**; không đụng việc chưa commit của phiên khác.
- Không đổi schema, không có sự kiện mới. Hàm tổng hợp chỉ đọc; sửa tay (Task 5) đi qua `markAttendance` và API đã có, giữ nguyên quyền và hạn sửa.
- Quyền kiểm ở máy chủ. Ghi chú điểm danh không đưa ra trang này.
- Chuyên cần = (có mặt + muộn) / (có mặt + muộn + vắng); cần chú ý khi vắng ≥ `ATTENTION_CONSECUTIVE_ABSENT`.
- Đổi giao diện giảng viên ⇒ cập nhật `GIAO-DIEN.md` rồi `teacherAssistantGuide.ts`.

## Review Focus

- Giảng viên chỉ dạy đổi `?lop=` sang lớp khác, hoặc sang `all`: không thấy lớp mình không được xếp, kể cả nhóm chưa xếp lớp.
- `?lop=` là id lớp của khoá khác: không trả dữ liệu.
- Buổi được điểm danh sớm (trong 30 phút trước giờ): số ở bảng và ở khối "Chuyên cần" vẫn khớp.
- Hai buổi cùng một ngày: tiêu đề cột phân biệt được.
- Sinh viên chưa có dữ liệu nào: chuyên cần "—", không phải 0%.

---

### Task 1: Hàm đọc dữ liệu

**Files:** Create `packages/core-lms/src/courses/attendanceOverview.ts`; Modify `courses/attendance.ts`, `courses/index.ts`; Test `courses/__tests__/attendanceOverview.test.ts`.

**Produces:**
- `attendanceStats(statuses: Array<AttendanceStatusValue | null>): { present, late, absent, excused, attendedRate: number | null, consecutiveAbsent, needsAttention }` và `countedMeetingsWhere(now: Date)` (không huỷ, và đã bắt đầu hoặc đã có dòng) trong `attendance.ts`.
- `getCourseAttendanceOverview(actorUserId, courseId, rawSection: string | undefined, db?, now?): Promise<CourseAttendanceOverview>` với `{ courseId, courseTitle, sections: {id,label}[], selected: string | null /* sectionId, "all", null khi không có lớp */, meetings: {id, sectionId, startsAt}[] /* rỗng khi "all" */, meetingCount, rows: (stats & {userId, displayName, email, sectionId, sectionLabel, cells: (status|null)[]})[] }`.

- [ ] Test (đỏ trước): hai lớp chọn đúng người và đúng buổi; chưa đánh dấu là `null` và không đổi chuyên cần; buổi huỷ/tương lai không có cột; buổi điểm danh sớm có cột và `getSectionAttendanceSummary` khớp từng số; buổi tự tạo QR có cột; lượt QR hết giờ được chốt trước khi đọc; `"all"` không có cột, đủ người; giảng viên chỉ dạy lớp A không thấy lớp B và nhóm mặc định, `?lop=B` ném `section_not_found`; người ngoài bị từ chối; khoá chưa chia lớp chọn thẳng "Cả khoá"; nhóm mặc định rỗng không hiện.
- [ ] Viết mã tối thiểu; chạy lại test và `attendance.test.ts`.

### Task 2: Trang và bảng

**Files:** Create `apps/web/src/lib/attendanceOverviewView.ts` (+ test), `apps/web/src/app/instructor/courses/[id]/diem-danh/{page.tsx,AttendanceOverviewTable.tsx,AttendanceOverviewTable.test.tsx}`.

**Produces:** `filterSortRows(rows, query, sort: {key: "name"|"absent"|"rate", dir: "asc"|"desc"})`, `meetingColumnLabels(startsAts: string[]): string[]` ("03/12", thêm giờ khi trùng ngày), `overviewTotals(rows): {learners, rate: number|null, attention}`.

- [ ] Test (đỏ trước): tìm không dấu theo tên và email; sắp xếp, "—" luôn cuối; nhãn cột khi trùng ngày; tổng chuyên cần gộp; bảng có cột buổi + ký hiệu ✓/M/V/P/– kèm tên trạng thái đọc được; chế độ "Tất cả lớp" có cột "Lớp", không cột buổi; một lớp thì không có ô chọn; tiêu đề cột liên kết đến trang buổi.
- [ ] Viết mã; chạy test.

### Task 3: Lối vào và hướng dẫn

**Files:** Modify `courses/[id]/page.tsx` (tab "Lớp học": nút "Tổng hợp điểm danh"), `sections/[sectionId]/SectionAttendanceSummary.tsx` (prop `overviewHref`, liên kết "Xem theo từng buổi") và hai trang dùng nó; `docs/hoc-lieu/huong-dan-limio/GIAO-DIEN.md`; `apps/web/src/lib/teacherAssistantGuide.ts`.

- [ ] Test (đỏ trước) cho liên kết của `SectionAttendanceSummary` và câu hướng dẫn mới.
- [ ] Viết mã, cập nhật hướng dẫn; chạy `teacherAssistantFreshness.test.ts`.

### Task 4: Kiểm tra

- [ ] `pnpm typecheck`, `pnpm test` (exit 0), xem trang trên máy dev ở khổ rộng và khổ điện thoại.

---

### Task 5: Sửa tay một ô (yêu cầu thêm giữa chừng)

**Files:** Modify `courses/attendance.ts`, `courses/attendanceOverview.ts`, `diem-danh/AttendanceOverviewTable.tsx`, `meetings/[meetingId]/AttendanceClient.tsx`; Create `diem-danh/AttendanceCellDialog.tsx`, `diem-danh/cells.ts`, `web/src/lib/attendanceErrors.ts`.

**Produces:** `meetings[].lock: "not_assigned" | "closed" | "not_open" | null`.

- [x] Test core (đỏ trước): ba trạng thái hạn sửa; giảng viên chỉ dạy bị khoá ở buổi xếp người khác, khớp với `markAttendance` thật.
- [x] Test giao diện (đỏ trước): nhãn nút; cột khoá không có nút; lưu đúng buổi đúng người; trùng trạng thái không gửi; lỗi máy chủ và mất mạng; đóng bằng "Đóng"/Esc; dữ liệu mới thay phần tạm.
- [x] Viết mã; cập nhật `GIAO-DIEN.md`, hướng dẫn Lily, spec.

**Review Focus thêm:** ô bấm được mà máy chủ từ chối (lệch giữa `lock` và quyền ghi thật: giảng viên chỉ dạy, quản trị trường, buổi QR đang chạy); sửa tay trong lúc phiên QR của buổi đang chạy; sửa hai ô liên tiếp trước khi tải lại xong; bấm đúp khi đang lưu.
