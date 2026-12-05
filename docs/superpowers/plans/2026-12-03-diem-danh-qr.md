# Điểm danh bằng mã QR kèm quiz — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Giảng viên chiếu mã QR đổi mỗi 20 giây, sinh viên quét, làm quiz và được ghi vào bảng điểm danh đang có, với các lớp chống gian lận trong bản thiết kế.

**Architecture:** Logic nằm ở `packages/core-lms/src/courses/qrAttendance/` (mã quay vòng và vé là chữ ký HMAC không lưu DB; phiên, lượt làm, máy được lưu). `apps/web` chỉ lo cookie, route và giao diện. Lượt quá hạn được chốt khi có người đọc phiên và bởi cron mỗi phút.

**Tech Stack:** Next.js 14 App Router, Prisma + PostgreSQL, zod, vitest, `qrcode.react`, `jsqr`.

**Spec:** `docs/superpowers/specs/2026-12-03-diem-danh-qr-design.md` (đã duyệt 2026-12-03). Người thực hiện đọc cả hai.

## Global Constraints

- Hằng số (đặt ở `qrAttendance/constants.ts`): chu kỳ mã `QR_CYCLE_SEC = 20`; nhận mã vừa hết `QR_CODE_GRACE_MS = 5000`; vé vào `QR_TICKET_TTL_MS = 180_000`; bằng chứng quét lại `QR_RESCAN_PROOF_MS = 60_000`; trễ khi nộp `QR_SUBMIT_GRACE_MS = 5000`; muộn `QR_LATE_AFTER_MIN = 15`; buổi tự tạo `QR_ADHOC_DURATION_MIN = 150`; gia hạn `QR_EXTEND_SEC = 120`; tối đa `QR_MAX_QUESTIONS = 20`.
- Cài đặt phiên: `perStudent` 1..N (mặc định N); `durationSec` 15..900 (mặc định `30 * perStudent`, kẹp vào khoảng); `intakeMin` 1..30 (mặc định 5); `minCorrect` 0..perStudent (mặc định 0); `requireRescan` mặc định `false`.
- Dạng câu được phép: `mcq`, `multi`, `true_false_notgiven`, `gap_fill`, `ordering`, `matching`, `numerical`, `drag_drop_fill`. Câu đúng = được trọn điểm.
- Mọi hàm core nhận `db` và `now: Date` để test không phụ thuộc đồng hồ. Mọi thay đổi trạng thái phát `LearningEvent` trong cùng transaction. Payload không mang chữ câu hỏi, câu trả lời, mã máy.
- Không giới hạn tần suất theo IP (cả lớp chung một IP).
- Mọi URL trong QR và mọi chuyển hướng phải kèm `NEXT_PUBLIC_BASE_PATH`.
- Chuỗi hiển thị bằng tiếng Việt; tên nút đúng như spec: "Điểm danh QR", "+2 phút", "Kết thúc", "Quét lại mã khi nộp", "Quét mã để nộp", "Ghi vắng cho n người chưa điểm danh".
- **Cây làm việc đang có nhiều thay đổi chưa commit của việc khác** (gồm `schema.prisma`, `events.ts`, `core-lms/src/index.ts`, `activityLogLabels.ts`, `apiHelpers.ts`, `CLAUDE.md`). Chỉ thêm phần của tính năng này; không hoàn tác, không `git add -A`, không `git add` cả tệp đã bẩn từ trước.
- **Không commit, không push** khi chủ dự án chưa bảo. Làm thẳng trên `main`, không tạo nhánh hay worktree.
- **Không chạy `prisma format` và `prisma migrate dev`** (xem Task 1).
- Test core-lms chạy trên DB `feedbackme_test`; mốc trước khi làm: `attendance.test.ts` 29/29 xanh.

## Review Focus

1. Sinh viên bấm "Bắt đầu" hai lần hoặc mở hai tab cùng lúc → đúng một lượt, không lỗi 500 (test ở Task 5).
2. Giảng viên huỷ buổi khi phiên đang chạy → không vào, không nộp được, không ghi điểm danh (Task 5).
3. Đặt lại lịch khi một buổi đã có phiên QR nhưng chưa có dòng điểm danh nào → buổi đó không bị xoá (Task 2).
4. Hai câu trả lời lưu gần như cùng lúc → cả hai còn nguyên (Task 5).
5. Ứng dụng chạy dưới đường dẫn con `/limio` và 60 người quét sau cùng một IP → link QR đúng tiền tố, không ai bị chặn tần suất (Task 8).

## File Structure

| Tệp | Trách nhiệm |
|---|---|
| `packages/core-lms/src/courses/qrAttendance/constants.ts` | Hằng số, danh sách dạng câu |
| `…/qrAttendance/errors.ts` | `QrAttendanceError` |
| `…/qrAttendance/code.ts` | Mã quay vòng, vé, băm máy (hàm thuần) |
| `…/qrAttendance/questions.ts` | Cài đặt, chụp câu hỏi, bản cho sinh viên, đếm câu đúng (hàm thuần) |
| `…/qrAttendance/sessions.ts` | Chuẩn bị, mở, gia hạn, kết thúc, màn chiếu |
| `…/qrAttendance/attempts.ts` | Quét, bắt đầu, lưu, quét lại, nộp, chốt, ghi điểm danh |
| `…/qrAttendance/monitor.ts` | Màn theo dõi, nhãn đáng ngờ, ghi vắng, dữ liệu trang lớp |
| `…/qrAttendance/index.ts` | Xuất công khai |
| `apps/web/src/lib/qrAttendance.ts` | Tên cookie, dựng/đọc link QR, chữ lỗi và nhãn |
| `apps/web/src/app/api/qr-attendance/**` | Route HTTP |
| `apps/web/src/app/instructor/courses/[id]/sections/[sectionId]/qr/` | Biểu mẫu mở phiên |
| `apps/web/src/app/instructor/qr-attendance/[sessionId]/` (+ `chieu/`) | Màn theo dõi, màn chiếu |
| `apps/web/src/app/instructor/courses/[id]/diem-danh-chua-xep-lop/` | Trang của nhóm chưa xếp lớp |
| `apps/web/src/app/diem-danh/[sessionId]/` | Màn sinh viên |

---

### Task 1: Dữ liệu, migration, sự kiện

**Files:**
- Modify: `packages/db/prisma/schema.prisma`, `packages/shared-types/src/events.ts`, `apps/web/src/lib/activityLogLabels.ts`
- Create: `packages/db/prisma/migrations/20261203090000_qr_attendance/migration.sql`
- Test: `packages/core-lms/src/courses/__tests__/qrAttendanceSchema.test.ts`

**Interfaces — Produces:**

```prisma
enum AttendanceMethod { manual qr bulk_absent }
// StudentAttendance: method AttendanceMethod @default(manual)
// ClassMeeting:      adhoc Boolean @default(false); qrSessions QrAttendanceSession[]; qrDevices QrAttendanceDevice[]

model QrAttendanceSession {
  id             String    @id @default(uuid())
  meetingId      String
  openedById     String?
  secret         String
  settings       Json      // QrSettings
  questions      Json      // QrQuestion[]
  intakeClosesAt DateTime
  endedAt        DateTime?
  endedManually  Boolean   @default(false)
  createdAt      DateTime  @default(now())
  // meeting (Cascade), openedBy (SetNull), attempts, blocks
  @@index([meetingId, createdAt])
}
model QrAttendanceAttempt {
  id            String    @id
  sessionId     String
  userId        String
  deviceHash    String
  entrySlot     Int
  questionIds   Json      // string[] theo thứ tự hiển thị
  answers       Json      @default("{}")
  startedAt     DateTime
  deadlineAt    DateTime
  rescanAt      DateTime?
  submittedAt   DateTime? // null sau khi đóng = "Chưa nộp"
  autoSubmitted Boolean   @default(false)
  closedAt      DateTime?
  correctCount  Int?
  passed        Boolean?
  // session (Cascade), user (Cascade)
  @@unique([sessionId, userId])
  @@index([userId, startedAt])
  @@index([deviceHash])
}
model QrAttendanceDevice {
  id         String   @id @default(uuid())
  meetingId  String
  deviceHash String
  userId     String
  createdAt  DateTime @default(now())
  // meeting (Cascade), user (Cascade)
  @@unique([meetingId, deviceHash])
}
model QrAttendanceDeviceBlock {
  id          String   @id @default(uuid())
  sessionId   String
  userId      String   // người bị chặn
  ownerUserId String   // chủ của máy
  deviceHash  String
  createdAt   DateTime @default(now())
  // session, user, owner: đều Cascade
  @@index([sessionId])
  @@index([userId])
}
```

`events.ts`: `AttendanceQrOpened = "attendance.qr.opened"`, `AttendanceQrEnded = "attendance.qr.ended"`, `AttendanceQrAttemptSubmitted = "attendance.qr.attempt_submitted"`, `AttendanceQrDeviceBlocked = "attendance.qr.device_blocked"`, `ClassMeetingAdhocAdded = "class.meeting.adhoc_added"`; `type AttendanceMethodValue = "manual" | "qr" | "bulk_absent"`; `QR_ERROR_CODES` (mảng `as const`, đúng danh sách ở Task 3) và `type QrErrorCode = (typeof QR_ERROR_CODES)[number]`; thêm `method: AttendanceMethodValue` vào `AttendanceStudentMarkedPayload`. Payload mới (`{sessionId, meetingId, sectionId, courseId}` làm gốc): Opened thêm `questionCount, perStudent, durationSec, intakeMin, minCorrect, requireRescan`; Ended thêm `manual, attempts, passed`; AttemptSubmitted thêm `attemptId, correctCount, total, passed, auto`; DeviceBlocked không thêm gì; `ClassMeetingAdhocAddedPayload = {meetingId, sectionId, courseId}`.

- [ ] **Step 1: Viết test hỏng**

```ts
// dựng khoá + lớp + một ClassMeeting bằng prisma.classMeeting.create
it("buổi và dòng điểm danh có giá trị mặc định mới", async () => {
  expect(meeting.adhoc).toBe(false);
  expect(row.method).toBe("manual");
});
it("một máy chỉ thuộc một người trong một buổi", async () => {
  await prisma.qrAttendanceDevice.create({ data: { meetingId, deviceHash: "h", userId: a } });
  await expect(prisma.qrAttendanceDevice.create({ data: { meetingId, deviceHash: "h", userId: b } })).rejects.toMatchObject({ code: "P2002" });
});
it("mỗi buổi chỉ một phiên chưa kết thúc", async () => {
  await newSession(meetingId, { endedAt: null });
  await expect(newSession(meetingId, { endedAt: null })).rejects.toMatchObject({ code: "P2002" });
  await expect(newSession(meetingId, { endedAt: new Date() })).resolves.toBeTruthy();
});
```

- [ ] **Step 2:** `pnpm --filter @feedbackme/core-lms exec vitest run src/courses/__tests__/qrAttendanceSchema.test.ts` → FAIL.
- [ ] **Step 3: Sửa schema và viết migration.** Trước khi sửa: `cp packages/db/prisma/schema.prisma <scratchpad>/schema.before.prisma`. Sửa tay (kèm back-relation trên `User`). Sinh SQL: `pnpm --filter @feedbackme/db exec prisma migrate diff --from-schema-datamodel <scratchpad>/schema.before.prisma --to-schema-datamodel prisma/schema.prisma --script > packages/db/prisma/migrations/20261203090000_qr_attendance/migration.sql`. Thêm cuối tệp:

```sql
-- Mỗi buổi tối đa một phiên chưa kết thúc. Prisma không khai báo được chỉ mục từng phần nên DB dựng bằng `db push` sẽ thiếu.
CREATE UNIQUE INDEX "QrAttendanceSession_meeting_running_key" ON "QrAttendanceSession"("meetingId") WHERE "endedAt" IS NULL;
```

- [ ] **Step 4: Áp migration** (dev và test, không đụng migration của việc khác):

```bash
docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -v ON_ERROR_STOP=1 < packages/db/prisma/migrations/20261203090000_qr_attendance/migration.sql
```

```bash
docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme_test -v ON_ERROR_STOP=1 < packages/db/prisma/migrations/20261203090000_qr_attendance/migration.sql
```

```bash
pnpm --filter @feedbackme/db exec prisma migrate resolve --applied 20261203090000_qr_attendance
```

```bash
pnpm db:generate
```

- [ ] **Step 5:** Thêm sự kiện, payload, và nhãn tiếng Việt cho 5 sự kiện mới trong `activityLogLabels.ts`. `emitMarked` trong `attendance.ts` truyền `method: "manual"`.
- [ ] **Step 6:** Chạy lại test Step 2 → PASS; `pnpm --filter @feedbackme/core-lms typecheck` → không lỗi mới.

### Task 2: Buổi tự tạo không làm lệch lịch; phương thức điểm danh

**Files:**
- Modify: `courses/classSchedule.ts`, `courses/attendance.ts`, `courses/scheduleSummary.ts`, `courses/centerBoard.ts`, `courses/centerOverview.ts`, `courses/courseSessionPlan.ts`, `courses/meetingSummary.ts`, `courses/teacherCheckIn.ts`, `apps/web/src/app/me/muc-tieu/page.tsx`
- Test: `packages/core-lms/src/courses/__tests__/qrAttendanceAdhoc.test.ts`

**Interfaces — Produces:**
- `attendance.ts` xuất thêm: `assertAttendanceWritable(meeting: {status; startsAt: Date; endsAt: Date}, now: Date): void` (đổi tên `assertWritable`), `emitAttendanceMarked(tx, actorUserId, meeting: {id; sectionId; courseId}, userId, status, previousStatus, method: AttendanceMethodValue): Promise<void>`.
- `MeetingItem` có thêm `adhoc: boolean`.

- [ ] **Step 1: Test hỏng.** Dùng `PLAN`/`SETUP_NOW` như `attendance.test.ts`; "buổi tự tạo" = `prisma.classMeeting.create({ data: { sectionId, startsAt, endsAt, adhoc: true } })`.

```ts
it("Q21: đặt lịch sau khi có buổi tự tạo: số thứ tự 1..4, đủ 4 buổi, buổi tự tạo seq null", async () => {
  await addAdhoc(sectionId, "2026-10-27");
  await setClassSchedule(owner, sectionId, PLAN, prisma, SETUP_NOW);
  const real = await prisma.classMeeting.findMany({ where: { sectionId, adhoc: false }, orderBy: { startsAt: "asc" } });
  expect(real.map((m) => m.seq)).toEqual([1, 2, 3, 4]);
  expect((await adhocRow()).seq).toBeNull();
  const detail = await getClassSchedule(owner, sectionId);
  expect(detail.countedMeetings).toBe(4);
  expect(detail.shortBy).toBe(0);
});
it("buổi tự tạo không làm lớp thành 'đã có lịch' ở tóm tắt lớp", async () => {
  expect((await getCourseSectionScheduleSummaries(owner, courseId))[sectionId]!.hasSchedule).toBe(false);
});
it("Review 3: áp lại lịch không xoá buổi đã có phiên QR dù chưa ai được ghi", async () => {
  await newSession(futureMeetingId, { endedAt: new Date() });
  await setClassSchedule(owner, sectionId, { ...PLAN, slots: [{ weekday: 4, startTime: "18:30", durationMin: 120, room: "B2" }] }, prisma, SETUP_NOW);
  expect(await prisma.classMeeting.findUnique({ where: { id: futureMeetingId } })).not.toBeNull();
});
it("giảng viên đổi trạng thái hoặc ghi chú thì method về manual", async () => {
  await prisma.studentAttendance.create({ data: { meetingId, userId: an, status: "absent", method: "bulk_absent" } });
  await markAttendance(owner, meetingId, { entries: [{ userId: an, status: "excused" }] }, prisma, OPEN_NOW);
  expect((await row()).method).toBe("manual");
});
```

- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3: Sửa.** `renumber` chỉ đánh số buổi `adhoc: false`; `setClassSchedule` truy vấn `existing` với `adhoc: false` và `isReplaceable` thêm `_count.qrSessions === 0`; `countedMeetings` bỏ buổi tự tạo. Thêm `adhoc: false` vào: tóm tắt lớp (`scheduleSummary.ts`), `findConflicts` (tập `others`), `getOrgBoard`, `getOrgClassTimeline` (gồm `include`/`some` trên `classMeetings`), hai truy vấn `classMeeting` của `centerOverview.ts`, `freezeClosedMeetings`, `nextMeeting` trong `meetingSummary.ts`, hai truy vấn đối chiếu trong `teacherCheckIn.ts`, truy vấn `scheduled` ở `muc-tieu/page.tsx`. **Không** lọc ở `listTeacherMeetings`, `listLearnerMeetings`, `hasClassSchedule`, `getSectionAttendanceSummary`. Sau đó `grep -rn "classMeeting\|classMeetings" packages/core-lms/src apps/web/src` và soát chỗ còn lại.
- [ ] **Step 4:** Chạy test mới, rồi `pnpm --filter @feedbackme/core-lms exec vitest run src/courses` → PASS hết.

### Task 3: Hàm thuần — mã quay vòng, vé, câu hỏi

**Files:**
- Create: `qrAttendance/{constants,errors,code,questions}.ts`
- Test: `courses/__tests__/qrAttendanceCode.test.ts`, `qrAttendanceQuestions.test.ts`

**Interfaces — Produces:**

```ts
class QrAttendanceError extends Error { constructor(code: QrErrorCode, details?: unknown) }
// QrErrorCode và QR_ERROR_CODES nằm ở shared-types (Task 1), gồm: "validation_failed" | "session_not_found" | "meeting_not_found" | "section_not_found" | "bank_not_found"
  | "meeting_not_now" | "need_makeup_meeting" | "adhoc_not_allowed" | "session_running" | "session_closed" | "intake_closed"
  | "code_expired" | "ticket_expired" | "not_in_section" | "device_taken" | "already_present" | "attempt_not_found"
  | "attempt_closed" | "attempt_other_device" | "rescan_required" | "rescan_same_cycle" | "no_ended_session";

// code.ts
qrSlot(now: Date): number
qrSlotRemainingMs(now: Date): number
signQrCode(secret: string, sessionId: string, slot: number): string            // base64url, 16 ký tự
verifyQrCode(secret: string, sessionId: string, code: { slot: number; sig: string }, now: Date): boolean
signQrTicket(secret: string, sessionId: string, deviceHash: string, slot: number, now: Date): string  // "slot.expMs.sig"
readQrTicket(secret: string, sessionId: string, deviceHash: string, ticket: string | undefined, now: Date): { slot: number } | null
hashQrDevice(deviceId: string): string                                           // sha256 hex

// questions.ts
interface QrSettings { perStudent: number; durationSec: number; intakeMin: number; minCorrect: number; requireRescan: boolean }
interface QrQuestion { id: string; type: ExamQuestionType; prompt: string; config: unknown; points: number; bankQuestionId: string | null }
interface QrQuickInput { kind: "single" | "multi"; prompt: string; options: Array<{ label: string; isCorrect: boolean }> }  // 2..6 đáp án
interface QrStudentQuestion { id; type; prompt; points; config: Record<string, unknown>; optionOrder?: string[] }
resolveQrSettings(raw: unknown, questionCount: number): QrSettings
buildQuickQuestion(raw: unknown): QrQuestion                                     // single→mcq, multi→multi, kiểm bằng configSchemaForType
drawQuestionIds(questions: QrQuestion[], k: number, seed: string): string[]      // seededShuffle rồi cắt k
toStudentQuestion(q: QrQuestion, attemptId: string): QrStudentQuestion           // toPublicQuestionConfig(type, config, `${attemptId}:${q.id}`)
countCorrect(questions: QrQuestion[], ids: string[], answers: Record<string, unknown>): number  // gradeExamAnswer(...).autoScore === points
```

- [ ] **Step 1: Test hỏng.**

```ts
const T0 = new Date("2026-12-07T01:00:00.000Z"); // đúng đầu một chu kỳ
const at = (ms: number) => new Date(T0.getTime() + ms);
it("Q4: mã hiện tại hợp lệ; mã chu kỳ trước chỉ trong 5 giây đầu", () => {
  const slot = qrSlot(T0), sig = signQrCode("k", "s1", slot);
  expect(verifyQrCode("k", "s1", { slot, sig }, at(19_999))).toBe(true);
  expect(verifyQrCode("k", "s1", { slot, sig }, at(24_999))).toBe(true);
  expect(verifyQrCode("k", "s1", { slot, sig }, at(25_000))).toBe(false);
  expect(verifyQrCode("k", "s1", { slot, sig }, at(-1))).toBe(false);          // mã tương lai
  expect(verifyQrCode("k", "s2", { slot, sig }, T0)).toBe(false);
});
it("vé sống 180 giây và gắn với máy", () => {
  const t = signQrTicket("k", "s1", "dev", 7, T0);
  expect(readQrTicket("k", "s1", "dev", t, at(180_000))).toEqual({ slot: 7 });
  expect(readQrTicket("k", "s1", "dev", t, at(180_001))).toBeNull();
  expect(readQrTicket("k", "s1", "other", t, T0)).toBeNull();
  expect(readQrTicket("k", "s1", "dev", t.replace(/^7\./, "9."), T0)).toBeNull();
});
it("cài đặt mặc định và giới hạn", () => {
  expect(resolveQrSettings({}, 3)).toEqual({ perStudent: 3, durationSec: 90, intakeMin: 5, minCorrect: 0, requireRescan: false });
  expect(resolveQrSettings({ perStudent: 1 }, 5).durationSec).toBe(30);
  expect(resolveQrSettings({}, 20).durationSec).toBe(600);
  for (const bad of [{ perStudent: 4 }, { durationSec: 14 }, { durationSec: 901 }, { intakeMin: 31 }, { minCorrect: 4 }])
    expect(() => resolveQrSettings(bad, 3)).toThrow("validation_failed");
  expect(() => resolveQrSettings({}, 21)).toThrow("validation_failed");
});
it("Q8: bản cho sinh viên không lộ đáp án, rút đúng k câu, ổn định theo lượt", () => {
  const json = JSON.stringify(allTypes.map((q) => toStudentQuestion(q, "att1")));   // một câu mỗi dạng được phép
  for (const k of ["isCorrect", "acceptedAnswers", "explanation", "\"correct\"", "blankIndex"]) expect(json).not.toContain(k);
  expect(drawQuestionIds(five, 2, "att1")).toHaveLength(2);
  expect(drawQuestionIds(five, 2, "att1")).toEqual(drawQuestionIds(five, 2, "att1"));
});
it("đúng một phần tính là sai; không trả lời là sai", () => {
  expect(countCorrect([multiAB], ["m"], { m: { optionIds: ["a"] } })).toBe(0);
  expect(countCorrect([multiAB], ["m"], { m: { optionIds: ["a", "b"] } })).toBe(1);
  expect(countCorrect([multiAB], ["m"], {})).toBe(0);
});
```

- [ ] **Step 2:** Chạy hai tệp → FAIL.
- [ ] **Step 3: Viết bốn tệp.** HMAC-SHA256; so chữ ký bằng `timingSafeEqual`. `optionOrder` chỉ cho `mcq`/`multi` (`seededShuffle(ids, `${attemptId}:opt:${q.id}`)`).
- [ ] **Step 4:** Chạy → PASS.

### Task 4: Mở và điều khiển phiên

**Files:**
- Create: `qrAttendance/sessions.ts`, `qrAttendance/index.ts`; Modify: `courses/index.ts` (thêm `export * from "./qrAttendance"`)
- Test: `courses/__tests__/qrFixture.ts`, `qrAttendanceSessions.test.ts`

**Interfaces — Consumes:** Task 1–3; `getTeachingScope`, `assertCanTeachMeeting`, `resolveDefaultSectionId`.
**Produces:**

```ts
type QrPhase = "open" | "submit_only" | "ended";
qrPhase(s: { intakeClosesAt: Date; endedAt: Date | null }, openDeadlines: Date[], now: Date): QrPhase
prepareQrSession(actorUserId, sectionId, db?, now?): Promise<{
  section: { id; name; label; courseId; courseTitle; isDefault };
  choice: { kind: "meetings"; meetings: Array<{ id; seq; startsAt; endsAt; adhoc }> } | { kind: "adhoc" } | { kind: "need_makeup" };
  runningSessionId: string | null;
  banks: Array<{ id; name; questionCount }>;
}>
listQrBankQuestions(actorUserId, sectionId, bankId, q?: string, db?): Promise<Array<{ id; type; prompt }>>   // tối đa 200, bỏ câu archived và dạng không chấm tự động
openQrSession(actorUserId, raw: { sectionId; meetingId?; adhocDurationMin?; bankQuestionIds?: string[]; quickQuestions?: QrQuickInput[]; settings? }, db?, now?): Promise<{ sessionId; meetingId }>
extendQrIntake(actorUserId, sessionId, db?, now?): Promise<{ intakeClosesAt: string }>   // max(now, intakeClosesAt) + 120s; phiên ended → session_closed
getQrProjector(actorUserId, sessionId, db?, now?): Promise<{ phase: QrPhase; sectionLabel; meetingStartsAt; intakeRemainingMs;
  code: { slot; sig; remainingMs } | null; counts: { roster; present; working; toCheck } }>   // không có tên, không có secret; toCheck = 0 cho tới Task 6
```

Luật:
- `label`: tên lớp; lớp mặc định là "Cả khoá" nếu khoá không có lớp khác, ngược lại "Chưa xếp lớp".
- Buổi ứng viên: không huỷ, `startsAt - 30 phút <= now <= endsAt`, người này được dạy. Có `meetingId` mà không nằm trong đó → `meeting_not_now`.
- Không có ứng viên: lớp có `ClassSchedule` → `need_makeup`; không có → `adhoc` nếu scope `manage` hoặc `section.instructorId === actor`, ngược lại `adhoc_not_allowed`. Lớp mặc định: chỉ `manage` (kể cả khi có buổi).
- Buổi tự tạo: `startsAt = now`, dài `adhocDurationMin ?? 150` (15..480), `adhoc: true`, `seq: null`; phát `class.meeting.adhoc_added`.
- Câu từ ngân hàng: ngân hàng của mình, hoặc `visibility: "course"` của đúng khoá này mà mình có tên; khác → `bank_not_found`. Chụp `prompt/config/points`. Tổng câu 1..20.
- `secret = randomBytes(32).toString("base64url")`. Trước khi chèn, chốt phiên đến hạn của buổi (Task 5 cung cấp; ở task này chỉ bắt P2002 → `session_running`).

- [ ] **Step 1: Fixture** `setupQr(tag)` → `{ owner, courseId, sectionId, an, binh, chi, outsider }`: lớp "Lớp A" **không** đặt lịch, ba người trong lớp. Hằng `T0 = new Date("2026-12-07T01:00:00.000Z")`, `QUICK` (một câu single "1+1?" đáp án đúng "2"), `openOne(f, settings?)`.
- [ ] **Step 2: Test hỏng.**

```ts
it("Q1: lớp chưa đặt lịch: người quản khoá mở được, tạo một buổi tự tạo 150 phút", async () => {
  expect((await prepareQrSession(f.owner, f.sectionId, prisma, T0)).choice.kind).toBe("adhoc");
  const { meetingId } = await openOne(f);
  const m = await prisma.classMeeting.findUniqueOrThrow({ where: { id: meetingId } });
  expect([m.adhoc, m.seq, m.endsAt.getTime() - m.startsAt.getTime()]).toEqual([true, null, 150 * 60_000]);
});
it("Q2: lớp đã đặt lịch: trong giờ thì dùng buổi đó; ngoài giờ trả need_makeup và không tạo buổi", ...);
it("Q3: người ngoài không mở được; người chỉ dạy không mở được nhóm chưa xếp lớp; giảng viên phụ trách lớp tự tạo được buổi", ...);
it("Q22: khoá chưa chia lớp: mở được cho lớp mặc định, label 'Cả khoá'", ...);
it("mỗi buổi một phiên đang chạy", async () => { await openOne(f); await expect(openOne(f)).rejects.toMatchObject({ code: "session_running" }); });
it("câu ngân hàng được chụp lại: sửa ngân hàng sau không đổi phiên; ngân hàng người khác bị từ chối", ...);
it("Q16: phát attendance.qr.opened và class.meeting.adhoc_added; payload không chứa '1+1?'", ...);
it("màn chiếu trả mã kiểm được bằng secret, không trả secret hay tên", ...);
it("+2 phút cộng từ mốc muộn hơn giữa bây giờ và hạn cũ", ...);
it("qrPhase: open → submit_only trong 180 s sau hạn hoặc còn lượt dở (hạn + 5 s) → ended; endedAt → ended", ...);
```

- [ ] **Step 3:** Chạy → FAIL. **Step 4:** Viết `sessions.ts`, `index.ts`. **Step 5:** Chạy → PASS.

### Task 5: Lượt của sinh viên và ghi điểm danh

**Files:**
- Create: `qrAttendance/attempts.ts`; Modify: `sessions.ts` (gọi chốt trước khi mở, thêm `endQrSession`)
- Test: `courses/__tests__/qrAttendanceAttempts.test.ts`

**Interfaces — Produces:**

```ts
interface QrDevice { deviceHash: string; ticket?: string }
enterQr(input: { sessionId; slot: number; sig: string; deviceHash: string; userId: string | null }, db?, now?): Promise<{ kind: "ticket"; ticket: string } | { kind: "rescanned" }>
getQrStudentState(userId, sessionId, device: QrDevice, db?, now?): Promise<
  | { state: "not_in_section"; sectionName } | { state: "already_present" } | { state: "closed" } | { state: "need_scan" }
  | { state: "ready"; sectionName; questionCount; durationSec; requireRescan }
  | { state: "working"; remainingMs; requireRescan; rescanProofMs; questions: QrStudentQuestion[]; answers: Record<string, unknown> }
  | { state: "done"; result: "present" | "late" | "conflict" | "failed" | "not_submitted"; correctCount; total }>
startQrAttempt(userId, sessionId, device, db?, now?): Promise<{ attemptId }>
saveQrAnswer(userId, sessionId, deviceHash, raw: { questionId; answer }, db?, now?): Promise<void>
rescanQr(userId, sessionId, deviceHash, code: { slot; sig }, db?, now?): Promise<{ proofMs: number }>
submitQrAttempt(userId, sessionId, deviceHash, raw: { answers?: Record<string, unknown> }, db?, now?): Promise<{ passed; correctCount; total }>
finalizeDueQr(filter: { meetingId?: string; sessionId?: string }, db?, now?): Promise<{ closedAttempts; endedSessions }>
endQrSession(actorUserId, sessionId, db?, now?): Promise<{ closedAttempts }>
```

Luật:
- `enterQr`: người đã đăng nhập đang có lượt mở ở phiên này trên máy này → xử lý như `rescanQr`, trả `rescanned`. Ngược lại phase phải `open` (`intake_closed` / `session_closed`), mã đúng (`code_expired`).
- `startQrAttempt` kiểm theo thứ tự: phiên chưa `ended` và buổi không huỷ (`session_closed`); thuộc lớp, `active|completed` (`not_in_section`); đã có lượt → cùng máy thì trả lượt cũ, khác máy `attempt_other_device`; đã có dòng present/late ở buổi (`already_present`); vé hợp lệ (`ticket_expired`); máy: tạo `QrAttendanceDevice`, nếu thuộc người khác thì ghi `QrAttendanceDeviceBlock` + sự kiện `device_blocked` **ngoài transaction bị huỷ** rồi ném `device_taken`. Trùng P2002 khi hai lần bấm song song → trả lượt đã có. `deadlineAt = now + durationSec`.
- `saveQrAnswer`: lượt mở, đúng máy, câu thuộc lượt, `now <= deadlineAt + 5s` (`attempt_closed`). Gộp bằng một câu `UPDATE ... SET "answers" = "answers" || $1::jsonb WHERE id = $2 AND "closedAt" IS NULL`.
- `rescanQr`: mã còn hạn (`code_expired`), `slot > entrySlot` (`rescan_same_cycle`), đặt `rescanAt = now`.
- `submitQrAttempt`: lượt đã đóng bằng nộp → trả lại kết quả cũ; `requireRescan` mà không có `rescanAt` trong 60 s → `rescan_required` (câu trả lời kèm theo vẫn được lưu); quá hạn → `attempt_closed`.
- Đóng lượt (một hàm duy nhất, cập nhật có điều kiện `closedAt: null` để không chốt hai lần): `correctCount`, `passed`, sự kiện `attempt_submitted` (`eventKey = attendance.qr.attempt_submitted:<attemptId>`). Quá `deadlineAt + 5s`: tắt quét lại → `submittedAt = deadlineAt`, `autoSubmitted`, chấm bài đã lưu; bật → `submittedAt = null`, `passed = false`, không phát sự kiện nộp.
- Ghi điểm danh khi `passed` và buổi không huỷ: mốc = max(`meeting.startsAt`, `createdAt` phiên đầu tiên của buổi); `startedAt > mốc + 15 phút` → `late`, ngược lại `present`. Chưa có dòng → tạo `method: "qr"`, `markedById: openedById`. Dòng `bulk_absent` → cập nhật. Dòng khác → giữ nguyên. Phát `attendance.student.marked` bằng `emitAttendanceMarked`.
- `finalizeDueQr`: đóng lượt quá hạn; phiên có phase `ended` mà `endedAt` null → đặt `endedAt`, phát `attendance.qr.ended` (`eventKey` theo sessionId). `endQrSession` (kiểm `assertCanTeachMeeting`): đặt `endedAt`, `endedManually`, đóng **mọi** lượt mở như thể đến hạn (tắt quét lại: `submittedAt = now`).
- Mọi hàm đọc/ghi phiên (`getQrStudentState`, `startQrAttempt`, `getQrProjector`, `openQrSession`) gọi `finalizeDueQr` trước.

- [ ] **Step 1: Test hỏng.** Helper:

```ts
async function scan(sessionId: string, userId: string | null, dev: string, now: Date) {
  const { secret } = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
  const slot = qrSlot(now);
  return enterQr({ sessionId, slot, sig: signQrCode(secret, sessionId, slot), deviceHash: hashQrDevice(dev), userId }, prisma, now);
}
// join(sessionId, userId, dev, now) = scan rồi startQrAttempt; trả { attemptId, deviceHash }
```

```ts
it("Q4: mã quá hạn bị từ chối, không tạo lượt", ...);
it("Q5: quét khi chưa đăng nhập, 179 s sau bắt đầu được; 181 s → ticket_expired", ...);
it("Q6: người ngoài lớp → not_in_section", ...);
it("Q7: máy của An, Bình dùng → device_taken, có 1 block và 1 sự kiện; vẫn bị chặn ở phiên thứ hai của buổi", ...);
it("Q8: chọn 3 làm 2: nhận 2 câu; tải lại giữ câu, câu trả lời và đồng hồ", ...);
it("Q9: lưu sau hạn 5,001 s → attempt_closed; tắt quét lại, không gửi nộp: finalizeDueQr chốt bằng bài đã lưu và ghi present", ...);
it("Q10: minCorrect 0 nộp sai vẫn present; minCorrect 1 trả lời sai → không có dòng", ...);
it("Q11: bật quét lại: nộp không quét → rescan_required, câu trả lời còn; quét cùng chu kỳ → rescan_same_cycle; chu kỳ sau → nộp được; để quá 60 s → rescan_required; hết hạn không nộp → not_submitted, không có dòng", ...);
it("Q12: dòng Vắng đánh tay giữ nguyên, trạng thái sinh viên là conflict", ...);
it("Q13: bắt đầu sau mốc 15 phút 1 giây → late; buổi đã lịch nhưng mở mã trễ 20 phút, bắt đầu ngay → present", ...);
it("Q14: hết giờ nhận: quét mới intake_closed; vé quét trước còn hạn vẫn bắt đầu; bấm Kết thúc thì vé vô hiệu (session_closed)", ...);
it("Q24: dòng bulk_absent đổi thành present khi đạt; dòng manual giữ nguyên", ...);
it("đã có mặt thì phiên sau báo already_present", ...);
it("Q16: attempt_submitted và student.marked(method qr); payload không chứa câu trả lời hay deviceHash", ...);
it("Review 1: hai startQrAttempt song song → cùng một attemptId", ...);
it("Review 2: huỷ buổi giữa phiên → enter/start/submit báo session_closed, không có dòng điểm danh", ...);
it("Review 4: Promise.all lưu hai câu → answers có đủ hai khoá", ...);
it("lượt đang làm không tiếp tục được trên máy khác (attempt_other_device)", ...);
```

- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết `attempts.ts`. **Step 4:** Chạy cả các tệp `qrAttendance*` → PASS.

### Task 6: Theo dõi, nhãn đáng ngờ, ghi vắng

**Files:**
- Create: `qrAttendance/monitor.ts`; Modify: `qrAttendance/sessions.ts` (`counts.toCheck`); Test: `courses/__tests__/qrAttendanceMonitor.test.ts`

**Interfaces — Produces:**

```ts
type QrFlag = "shared_device_attempt" | "other_persons_device" | "new_device";
interface QrMonitorRow { userId; displayName; status: AttendanceStatusValue | null; correctCount: number | null; total: number | null; flags: QrFlag[]; conflict: boolean }
getQrMonitor(actorUserId, sessionId, db?, now?): Promise<{
  session: { id; meetingId; sectionId; courseId; sectionLabel; meetingStartsAt; phase: QrPhase; intakeRemainingMs; settings: QrSettings };
  groups: { present: QrMonitorRow[]; working: QrMonitorRow[]; failed: QrMonitorRow[]; notScanned: QrMonitorRow[] };
  unmarked: Array<{ userId; displayName }>; canMarkAbsent: boolean }>
markRemainingAbsent(actorUserId, meetingId, raw: { userIds: string[] }, db?, now?): Promise<{ marked: number }>
listSectionAttendedMeetings(actorUserId, sectionId, db?): Promise<Array<{ id; startsAt; adhoc; seq; marked: number; lastQrSessionId: string | null }>>   // buổi tự tạo hoặc có dòng điểm danh, mới nhất trước
getUnassignedAttendanceEntry(actorUserId, courseId, db?): Promise<{ sectionId; unassigned: number; hasData: boolean; hasOtherSections: boolean } | null>   // null nếu không phải manage, hoặc không còn ai và chưa có dữ liệu
```

`getQrMonitor` và `markRemainingAbsent` gọi `finalizeDueQr` trước khi đọc.

Nhóm (theo buổi, gộp mọi phiên): `present` = dòng present/late; không thì `working` = có lượt mở; không thì `failed` = có lượt đã đóng (`conflict` khi lượt đạt mà dòng không phải present/late); còn lại `notScanned`.
Nhãn: `shared_device_attempt` = người nằm trong một block của buổi (bị chặn hoặc chủ máy); `other_persons_device` = máy của lượt từng có lượt đạt trước đó của người khác; `new_device` = người này từng có lượt đạt trước đó nhưng không lượt nào bằng máy này. `counts.toCheck` ở màn chiếu = số người có ít nhất một nhãn (sửa `getQrProjector` dùng cùng hàm).
`unmarked` = người trong lớp chưa có dòng, `enrolledAt <= endedAt` của phiên kết thúc muộn nhất. `canMarkAbsent` = buổi có phiên đã kết thúc, không phiên nào đang chạy, còn trong hạn sửa. `markRemainingAbsent`: không phiên đã kết thúc → `no_ended_session`; đang chạy → `session_running`; `assertAttendanceWritable`; chỉ ghi phần giao của `userIds` và `unmarked`; `absent`, `method: "bulk_absent"`, một sự kiện mỗi người.

- [ ] **Step 1: Test hỏng.**

```ts
it("Q15: dùng chung máy đánh dấu cả hai", ...);
it("Q15: đạt buổi 1 bằng máy x, buổi 2 máy y → new_device; Bình dùng máy x ở buổi 2 → other_persons_device", ...);
it("Q15: người lần đầu không có nhãn; getQrProjector không chứa tên 'An'", ...);
it("Q23: sau khi kết thúc, ghi vắng đúng 2 người chưa có dòng, dòng present giữ nguyên, 2 sự kiện method bulk_absent", ...);
it("Q23: đang chạy → session_running; người ghi danh sau khi phiên kết thúc không nằm trong unmarked; quá 7 ngày → attendance_closed", ...);
it("nhóm và conflict đúng", ...);
it("Q17/Q22: listSectionAttendedMeetings và getUnassignedAttendanceEntry; người chỉ dạy nhận null", ...);
```

- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết `monitor.ts`. **Step 4:** Chạy → PASS.

### Task 7: Dữ liệu cá nhân

**Files:** Modify: `auth/deleteUser.ts`, `auth/profile.ts`; Test: `auth/__tests__/qrAttendancePersonalData.test.ts`

- [ ] **Step 1: Test hỏng.**

```ts
it("Q18: bản xuất có lượt làm và lần bị chặn của mình, không có deviceHash, không có của người khác", async () => {
  const out = await exportProfile(an);
  const s = JSON.stringify(out);
  expect(s).toContain("qrAttendanceAttempts");
  expect(s).toContain("qrAttendanceDeviceBlocks");
  expect(s).not.toContain(anDeviceHash);
});
it("Q18: xoá người dùng xoá lượt, máy và block (cả khi là chủ máy)", async () => {
  await deleteUser(admin, an);
  expect(await prisma.qrAttendanceAttempt.count({ where: { userId: an } })).toBe(0);
  expect(await prisma.qrAttendanceDevice.count({ where: { userId: an } })).toBe(0);
  expect(await prisma.qrAttendanceDeviceBlock.count({ where: { OR: [{ userId: an }, { ownerUserId: an }] } })).toBe(0);
});
```

- [ ] **Step 2:** FAIL. **Step 3:** `deleteUser` thêm ba `deleteMany` cạnh khối CENTER (xoá user chỉ ẩn danh nên cascade không chạy). Export: `qrAttendanceAttempts` (startedAt, submittedAt, correctCount, passed, giờ buổi, tên lớp, khoá), `qrAttendanceDeviceBlocks` (createdAt, giờ buổi). **Step 4:** PASS.

### Task 8: Lớp web — link, cookie, API, cron

**Files:**
- Create: `apps/web/src/lib/qrAttendance.ts` (+ `.test.ts`), `apps/web/src/lib/qrAttendanceCookies.ts` (server), route dưới `apps/web/src/app/api/qr-attendance/`, `apps/web/src/app/api/cron/qr-attendance-tick/route.ts`
- Modify: `lib/apiHelpers.ts`, `src/middleware.ts` (thêm `"/diem-danh"` vào `PRIVATE_PREFIXES`), `docker/cron/crontab` (`*    * * * *  /usr/local/bin/run.sh qr-attendance-tick`)

**Interfaces — Produces:**

```ts
QR_DEVICE_COOKIE = "fbm_qr_device"
qrTicketCookie(sessionId): string                          // `fbm_qrt_${sessionId}`
qrEntryUrl(origin, basePath, sessionId, slot, sig): string // `${origin}${basePath}/api/qr-attendance/enter?s=&t=&k=`
parseQrEntryUrl(text): { sessionId; slot; sig } | null     // nhận mọi origin/tiền tố, đường dẫn kết thúc bằng /api/qr-attendance/enter
qrRateSubject(userId: string | null, deviceHash: string): string   // userId ?? deviceHash
QR_ERROR_TEXT: Record<QrErrorCode, string>
QR_FLAG_TEXT = { shared_device_attempt: "Thử dùng chung máy", other_persons_device: "Máy của người khác", new_device: "Máy lạ" }
readQrDevice(sessionId): { deviceId: string | null; deviceHash: string | null; ticket?: string }   // server, đọc cookies()
```

Route (đều `runtime = "nodejs"`, lỗi qua `mapKnownError`):

| Route | Ai | Gọi |
|---|---|---|
| `GET enter?s&t&k` | ai cũng được | đặt cookie máy (32 byte, 400 ngày) và cookie vé (180 s), `303` tới `${basePath}/diem-danh/<s>` (lỗi: `?loi=<code>`), dùng `Location` tương đối |
| `GET prepare?sectionId` · `GET bank-questions?sectionId&bankId&q` · `POST sessions` | giảng viên | Task 4 |
| `GET sessions/[id]` · `GET sessions/[id]/projector` · `POST sessions/[id]/extend` · `POST sessions/[id]/end` | giảng viên | Task 4–6 |
| `POST meetings/[meetingId]/mark-absent` | giảng viên | `markRemainingAbsent` |
| `GET sessions/[id]/me` · `POST …/start` · `PUT …/answers` · `POST …/rescan` · `POST …/submit` | sinh viên | Task 5 |
| `GET /api/cron/qr-attendance-tick` | `CRON_SECRET` | `finalizeDueQr({})` |

Mọi cookie `httpOnly`, `sameSite: "lax"`, `secure` ở production. Giới hạn bằng `allow()` theo `qrRateSubject`: enter 30/phút, start 10, answers 120, rescan 30, submit 20.
`mapKnownError(QrAttendanceError)`: `*_not_found` 404; `validation_failed` 400; `not_in_section`, `adhoc_not_allowed`, `attempt_other_device` 403; còn lại 409.
`QR_ERROR_TEXT` dùng đúng câu ở spec 5.11, gồm: `code_expired` "Mã đã đổi. Quét lại mã đang chiếu."; `device_taken` "Máy này đã điểm danh cho người khác trong buổi này."; `rescan_same_cycle` "Chờ mã đổi rồi quét lại."; `attempt_other_device` "Lượt này đang làm trên máy khác. Mở lại trên máy đó hoặc báo giảng viên."; `ticket_expired` "Đã quá hạn vào. Quét lại mã đang chiếu."; `intake_closed`/`session_closed` "Phiên điểm danh đã đóng. Báo giảng viên."; `need_makeup_meeting` "Lớp đã đặt lịch nhưng giờ này không có buổi. Thêm bằng “+ Thêm buổi dạy bù”.".

- [ ] **Step 1: Test hỏng** (`qrAttendance.test.ts`).

```ts
it("Review 5: link QR giữ tiền tố và đọc lại được", () => {
  const u = qrEntryUrl("https://x.vn", "/limio", "s-1", 42, "abc_-1");
  expect(u).toBe("https://x.vn/limio/api/qr-attendance/enter?s=s-1&t=42&k=abc_-1");
  expect(parseQrEntryUrl(u)).toEqual({ sessionId: "s-1", slot: 42, sig: "abc_-1" });
  expect(parseQrEntryUrl("https://x.vn/thi?code=1")).toBeNull();
});
it("Review 5: khoá giới hạn tần suất là người hoặc máy, không bao giờ là IP", () => {
  expect(qrRateSubject("u1", "h")).toBe("u1");
  expect(qrRateSubject(null, "h")).toBe("h");
});
it("mọi mã lỗi có chữ hiển thị", ...);   // duyệt danh sách QrErrorCode
```

- [ ] **Step 2:** `pnpm --filter @feedbackme/web exec vitest run src/lib/qrAttendance.test.ts` → FAIL. **Step 3:** Viết lib, route, mapping, cron, middleware. **Step 4:** PASS; `pnpm --filter @feedbackme/web typecheck` không lỗi mới.

### Task 9: Màn giảng viên — mở phiên, theo dõi, chiếu

**Files:**
- Create: `instructor/courses/[id]/sections/[sectionId]/qr/{page.tsx,OpenQrForm.tsx}`; `instructor/qr-attendance/[sessionId]/{page.tsx,QrMonitor.tsx}`; `instructor/qr-attendance/[sessionId]/chieu/{page.tsx,QrProjector.tsx}`
- Test: `instructor/qr-attendance/[sessionId]/QrMonitor.test.tsx` (kiểu render như `ExamQuestion.essay.test.tsx`)

**Interfaces — Consumes:** route Task 8.

- `OpenQrForm`: chọn buổi theo `choice` (`need_makeup`: chữ + liên kết tới trang lớp tab "Lịch dạy"; `adhoc`: ô số phút, mặc định 150); chọn câu từ ngân hàng và/hoặc "+ Gõ câu hỏi nhanh"; năm cài đặt với mặc định ở Global Constraints; nút "Mở điểm danh" → chuyển tới màn theo dõi. Có `?buoi=` thì chọn sẵn. Có phiên đang chạy thì chuyển thẳng.
- `QrMonitor`: hỏi `sessions/[id]` mỗi 4 s; bốn nhóm "Đã có mặt", "Đang làm", "Chưa đạt / chưa nộp", "Chưa quét"; nhãn `QR_FLAG_TEXT`; dòng conflict "đã quét QR, đang ghi là Vắng/Có phép"; nút "Màn chiếu" (mở tab mới), "+2 phút", "Kết thúc" (hộp xác nhận nêu số người đang làm dở), "Ghi vắng cho n người chưa điểm danh" (chỉ khi `canMarkAbsent` và n > 0; hộp xác nhận liệt kê tên, gửi đúng `userIds` đó); "Mở phiên mới" khi đã kết thúc; liên kết trang điểm danh của buổi; khối "Giới hạn" ghi bốn ý ở spec 5.5.
- `QrProjector`: phủ toàn màn (`fixed inset-0 z-50`); `QRCodeSVG` với `qrEntryUrl(location.origin, withBasePath(""), …)`; đếm ngược "đổi sau n giây", tải mã mới khi `remainingMs` hết (và ít nhất mỗi 3 s để cập nhật số); "Đã có mặt x/y · Đang làm z", "Nên kiểm tra n", thời gian nhận còn lại; "+2 phút", "Kết thúc". Phase `submit_only`: vẫn chiếu QR, chữ "Chỉ nhận bài nộp"; `ended`: bỏ QR. Mất mạng quá một chu kỳ thì ẩn QR cũ và báo.

- [ ] **Step 1: Test hỏng:** render `QrMonitor` với `canMarkAbsent: true`, `unmarked` 2 người → thấy "Ghi vắng cho 2 người chưa điểm danh"; bấm → hộp xác nhận có hai tên, `fetch` chưa gọi mark-absent; bấm xác nhận → gọi với đúng hai id. `canMarkAbsent: false` → không có nút.
- [ ] **Step 2:** FAIL. **Step 3:** Viết sáu tệp, dùng UI primitives sẵn có. **Step 4:** PASS.
- [ ] **Step 5: Xem bằng mắt** trên dev server (preview): mở phiên cho một lớp seed, chụp màn chiếu và màn theo dõi ở desktop; kiểm QR đổi sau 20 s, console không lỗi.

### Task 10: Màn sinh viên và nút quét

**Files:**
- Create: `apps/web/src/app/diem-danh/[sessionId]/{page.tsx,QrStudent.tsx,InPageScanner.tsx}`
- Modify: `lib/scanTarget.ts` (+ test hiện có), `components/ScanQrButton.tsx`
- Test: `diem-danh/[sessionId]/QrStudent.test.tsx`

- Trạng thái còn lại của `me`: `not_in_section` "Bạn không thuộc lớp <tên lớp>. Báo giảng viên."; `already_present` "Bạn đã được ghi có mặt."; `need_scan` và `closed` dùng `QR_ERROR_TEXT` của `ticket_expired` và `session_closed`.
- `page.tsx`: chưa đăng nhập → `redirect(`/signin?callbackUrl=/diem-danh/${id}`)`; có `?loi=` → hiện `QR_ERROR_TEXT`.
- `QrStudent`: theo `state` của `GET me`. `ready`: số câu, thời gian, câu "Limio ghi nhận trình duyệt dùng để điểm danh.", nút "Bắt đầu". `working`: đồng hồ theo `remainingMs`, mỗi câu dùng `components/exam/ExamQuestion` (`compact`, `optionOrder`), lưu mỗi lần đổi (ô gõ chữ: trễ 500 ms và khi rời ô); lưu lỗi mạng thì giữ ở máy, thử lại tới hết hạn; nút "Nộp"; khi `requireRescan` và chưa có bằng chứng: "Quét mã để nộp". `done`: "Đã ghi có mặt" / "Đã ghi có mặt (muộn)" / "Chưa đạt: đúng x/y câu, báo giảng viên" / "Chưa nộp, báo giảng viên" / conflict: "Đã nhận bài. Giảng viên đang ghi bạn khác trạng thái, hãy báo giảng viên.". Không hiện đáp án.
- `InPageScanner`: camera sau, `BarcodeDetector` hoặc `jsqr` (theo `ScanQrButton`), chỉ nhận `parseQrEntryUrl` cùng `sessionId`; quét được → `rescan` → tự `submit`; `rescan_same_cycle` thì báo và quét tiếp. Không mở được camera: "Không mở được camera. Hãy quét mã bằng camera điện thoại và mở bằng trình duyệt này."
- Quay lại từ camera hệ thống (`rescanProofMs > 0`): hiện "Đã quét. Bấm Nộp trong n giây.".
- `parseScanTarget` nhận link điểm danh và trả cờ `hard: true`; `ScanQrButton` dùng `window.location.assign(withBasePath(path))` cho đích đó; sửa chữ lỗi và `title` để nhắc cả điểm danh.

- [ ] **Step 1: Test hỏng:** `parseScanTarget(qrEntryUrl(...))` trả `{ path: "/api/qr-attendance/enter?...", hard: true }`; `QrStudent` ở `done/failed` có chữ "Chưa đạt: đúng 0/1 câu" và không có chữ đáp án; `working` + `requireRescan` + `rescanProofMs: 0` có nút "Quét mã để nộp", không có nút "Nộp".
- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS.
- [ ] **Step 5: Chạy thật ở preview**, khổ mobile: mở link `enter` hiện hành bằng tài khoản sinh viên seed → làm → nộp → màn theo dõi chuyển người đó sang "Đã có mặt"; thử thêm một phiên bật quét lại. Chụp màn hình. Nút bấm dùng được một tay (đáy màn hình).

### Task 11: Gắn vào trang lớp, trang buổi, mục "Lớp học"

**Files:**
- Modify: `sections/[sectionId]/page.tsx`, `meetings/[meetingId]/page.tsx`, `SectionScheduleClient.tsx` (nhãn "Buổi điểm danh" cho `adhoc`), `instructor/courses/[id]/SectionsClient.tsx`, `app/api/courses/[id]/sections/route.ts`
- Create: `sections/[sectionId]/AttendedMeetings.tsx`, `instructor/courses/[id]/diem-danh-chua-xep-lop/page.tsx`, `apps/web/src/lib/qrClassBlocks.ts` (+ `.test.ts`)

**Interfaces — Produces:**

```ts
qrClassBlocks(input: { centerEnabled: boolean; hasAttendanceData: boolean; tab: "lich-day" | "hoc-vien" | null }): { summary: boolean; meetingList: boolean }
meetingCards(input: { centerCourse: boolean; adhoc: boolean }): { checkIn: boolean; close: boolean }   // chỉ true khi centerCourse && !adhoc
```

- Trang lớp: nút "Điểm danh QR" cạnh tên lớp. Ngoài trung tâm và có dữ liệu: `SectionAttendanceSummary` + `AttendedMeetings` (liên kết trang điểm danh và phiên QR). Trung tâm: giữ nguyên hai tab.
- Trang buổi: nút "Điểm danh QR" (`/qr?buoi=<id>`) khi buổi không huỷ; "Xem phiên QR" khi đã có; gọi `finalizeDueQr({ meetingId })` trước `getMeetingAttendance`; ẩn thẻ theo `meetingCards`; lớp mặc định thì liên kết quay về `/instructor/courses/<id>/diem-danh-chua-xep-lop`; tiêu đề buổi tự tạo kèm "Buổi điểm danh".
- Mục "Lớp học": API trả thêm `unassignedAttendance` (= `getUnassignedAttendanceEntry`). Khoá chưa chia lớp: nút "Điểm danh QR" cho cả khoá; đã chia: nút trong thông báo "n học viên chưa được xếp lớp", và liên kết giữ khi `hasData`.
- Trang nhóm: tiêu đề "Điểm danh · <label>", nút "Điểm danh QR" (`/sections/<defaultId>/qr`), `SectionAttendanceSummary`, `AttendedMeetings`. Không phải `manage` → `notFound()`.

- [ ] **Step 1: Test hỏng.**

```ts
it("Q17: ngoài trung tâm có dữ liệu thì hiện chuyên cần và danh sách buổi", () => {
  expect(qrClassBlocks({ centerEnabled: false, hasAttendanceData: true, tab: null })).toEqual({ summary: true, meetingList: true });
  expect(qrClassBlocks({ centerEnabled: false, hasAttendanceData: false, tab: null })).toEqual({ summary: false, meetingList: false });
});
it("thẻ kết thúc buổi và bắt đầu buổi chỉ cho buổi thường của khoá trung tâm", () => {
  expect(meetingCards({ centerCourse: false, adhoc: false })).toEqual({ checkIn: false, close: false });
  expect(meetingCards({ centerCourse: true, adhoc: true })).toEqual({ checkIn: false, close: false });
  expect(meetingCards({ centerCourse: true, adhoc: false })).toEqual({ checkIn: true, close: true });
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS.
- [ ] **Step 5: Xem bằng mắt:** lớp đại học (trước và sau một phiên), khoá chưa chia lớp, lớp trung tâm (không đổi ngoài nút mới).

### Task 12: Tài liệu, Lily, kiểm toàn bộ

**Files:** Modify: `docs/hoc-lieu/huong-dan-limio/GIAO-DIEN.md` (mục điểm danh, theo đúng chữ trên màn hình), `apps/web/src/lib/teacherAssistantGuide.ts`, `CLAUDE.md` (dòng sự kiện lịch lớp: `attendance.qr.*`, `class.meeting.adhoc_added`, buổi `adhoc` bị loại khỏi đếm lịch, chỉ mục từng phần trong SQL thô)

- [ ] **Step 1:** Cập nhật `GIAO-DIEN.md` trước, rồi mục điểm danh trong kho hướng dẫn: cách mở, cài đặt, theo dõi, ghi vắng, nhóm chưa xếp lớp, ít nhất 2 `useCases` mới, và các giới hạn (không chặn được gọi video, không dùng GPS).
- [ ] **Step 2 (Q20):** `pnpm --filter @feedbackme/web exec vitest run src/lib/teacherAssistantFreshness.test.ts src/lib/teacherAssistantGuide.test.ts` → PASS.
- [ ] **Step 3:** `pnpm typecheck` và `pnpm test`. Ghi lại lỗi nào có sẵn từ trước (so bằng cách xem tệp lỗi có thuộc tính năng này không); lỗi do tính năng này phải sửa hết.
- [ ] **Step 4:** Đi qua Q1–Q24 trong spec, đánh dấu mục đã có test hoặc đã xem bằng mắt; Q19 (đọc được từ cuối lớp) và quét bằng điện thoại thật ghi rõ là chủ dự án cần thử.
- [ ] **Step 5:** Báo cáo danh sách tệp đã sửa và hỏi chủ dự án về việc commit (chỉ stage phần của tính năng).
