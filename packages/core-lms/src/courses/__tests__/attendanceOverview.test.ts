/**
 * Trang tổng hợp điểm danh cả khoá (docs/superpowers/specs/2026-12-05-tong-hop-diem-danh-design.md).
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { getSectionAttendanceSummary, markAttendance } from "../attendance";
import { getCourseAttendanceOverview } from "../attendanceOverview";
import { createCourse } from "../courses";
import { endQrSession } from "../qrAttendance/sessions";
import { createCourseSection } from "../sections";
import { resolveDefaultSectionId } from "../../learning/enroll";
import { MIN, T0, addTeacher, joinQr, later, makeUser, openOne, setupQr, takeQr, type QrFixture } from "./qrFixture";

const DAY = 24 * 60 * MIN;
/** "Bây giờ" của các test: một tuần sau T0. */
const NOW = later(7 * DAY);

async function addMeeting(sectionId: string, startsAt: Date, status: "planned" | "cancelled" = "planned") {
  return (await prisma.classMeeting.create({ data: { sectionId, startsAt, endsAt: later(90 * MIN, startsAt), status }, select: { id: true } })).id;
}

const mark = (owner: string, meetingId: string, entries: Array<[string, "present" | "late" | "absent" | "excused"]>, at: Date) =>
  markAttendance(owner, meetingId, { entries: entries.map(([userId, status]) => ({ userId, status })) }, prisma, at);

const overview = (actor: string, courseId: string, section?: string, now: Date = NOW) =>
  getCourseAttendanceOverview(actor, courseId, section, prisma, now);

/** Thêm "Lớp B" với một sinh viên. */
async function addSectionB(f: QrFixture, tag: string) {
  const { id } = await createCourseSection(f.owner, f.courseId, { name: "Lớp B" });
  const dung = await makeUser(`qr-${tag}-dung@e.com`, "Dũng Phạm");
  await prisma.enrollment.create({ data: { userId: dung, courseId: f.courseId, sectionId: id, courseVersion: 1, enrolledAt: later(-DAY) } });
  return { sectionB: id, dung };
}

const rowOf = <T extends { userId: string }>(rows: T[], userId: string) => rows.find((r) => r.userId === userId)!;

describe("một lớp", () => {
  it("đúng sinh viên, đúng buổi của lớp, chưa đánh dấu khác vắng", async () => {
    const f = await setupQr("ov-one");
    const { sectionB } = await addSectionB(f, "ov-one");
    const m1 = await addMeeting(f.sectionId, T0);
    const m2 = await addMeeting(f.sectionId, later(DAY));
    await addMeeting(sectionB, T0);
    await mark(f.owner, m1, [[f.an, "present"], [f.binh, "absent"], [f.chi, "excused"]], T0);
    await mark(f.owner, m2, [[f.an, "late"], [f.binh, "absent"]], later(DAY));

    const view = await overview(f.owner, f.courseId, f.sectionId);
    expect(view.selected).toBe(f.sectionId);
    expect(view.sections.map((s) => s.label)).toEqual(["Lớp A", "Lớp B"]);
    expect(view.meetings.map((m) => m.id)).toEqual([m1, m2]);
    expect(view.meetingCount).toBe(2);
    expect(view.rows.map((r) => r.displayName)).toEqual(["An Nguyễn", "Bình Trần", "Chi Lê"]);
    expect(rowOf(view.rows, f.an)).toMatchObject({ cells: ["present", "late"], present: 1, late: 1, attendedRate: 1 });
    expect(rowOf(view.rows, f.binh)).toMatchObject({ cells: ["absent", "absent"], absent: 2, attendedRate: 0, needsAttention: true });
    expect(rowOf(view.rows, f.chi)).toMatchObject({ cells: ["excused", null], excused: 1, absent: 0, attendedRate: null });
    expect(view.rows[0]).toMatchObject({ sectionId: f.sectionId, sectionLabel: "Lớp A", email: "qr-ov-one-an@e.com" });
  });

  it("không chọn lớp thì lấy lớp đầu theo tên", async () => {
    const f = await setupQr("ov-first");
    await addSectionB(f, "ov-first");
    expect((await overview(f.owner, f.courseId)).selected).toBe(f.sectionId);
  });

  it("buổi huỷ và buổi chưa đến không có cột", async () => {
    const f = await setupQr("ov-skip");
    const held = await addMeeting(f.sectionId, T0);
    await addMeeting(f.sectionId, later(DAY), "cancelled");
    await addMeeting(f.sectionId, later(30 * DAY));
    expect((await overview(f.owner, f.courseId, f.sectionId)).meetings.map((m) => m.id)).toEqual([held]);
  });

  it("buổi được điểm danh sớm có cột, và khối Chuyên cần của lớp khớp từng số", async () => {
    const f = await setupQr("ov-early");
    const m1 = await addMeeting(f.sectionId, T0);
    const soon = await addMeeting(f.sectionId, later(DAY));
    const at = later(DAY - 10 * MIN);
    await mark(f.owner, m1, [[f.an, "absent"], [f.binh, "present"]], T0);
    await mark(f.owner, soon, [[f.an, "present"]], at);

    const view = await overview(f.owner, f.courseId, f.sectionId, at);
    expect(view.meetings.map((m) => m.id)).toEqual([m1, soon]);
    const summary = await getSectionAttendanceSummary(f.owner, f.sectionId, prisma, at);
    for (const l of summary.learners) {
      const { present, late, absent, excused, attendedRate, consecutiveAbsent, needsAttention } = rowOf(view.rows, l.userId);
      expect({ present, late, absent, excused, attendedRate, consecutiveAbsent, needsAttention }).toEqual({
        present: l.present,
        late: l.late,
        absent: l.absent,
        excused: l.excused,
        attendedRate: l.attendedRate,
        consecutiveAbsent: l.consecutiveAbsent,
        needsAttention: l.needsAttention,
      });
    }
    expect(rowOf(summary.learners, f.an)).toMatchObject({ present: 1, absent: 1 });
  });

  it("buổi tự tạo của điểm danh QR có cột; lượt hết giờ được chốt trước khi đọc", async () => {
    const f = await setupQr("ov-qr");
    const { sessionId, meetingId } = await openOne(f);
    await takeQr(sessionId, f.an, "a");
    const open = await joinQr(sessionId, f.binh, "b");

    const view = await overview(f.owner, f.courseId, f.sectionId, later(60 * MIN));
    expect(view.meetings.map((m) => m.id)).toEqual([meetingId]);
    expect(rowOf(view.rows, f.an).cells).toEqual(["present"]);
    expect(rowOf(view.rows, f.chi).cells).toEqual([null]);
    expect((await prisma.qrAttendanceAttempt.findUniqueOrThrow({ where: { id: open.attemptId } })).closedAt).not.toBeNull();
  });
});

describe("tất cả lớp", () => {
  it("không có cột buổi, đủ sinh viên các lớp, mỗi người tính theo buổi của lớp mình", async () => {
    const f = await setupQr("ov-all");
    const { sectionB, dung } = await addSectionB(f, "ov-all");
    const a1 = await addMeeting(f.sectionId, T0);
    await addMeeting(f.sectionId, later(DAY));
    const b1 = await addMeeting(sectionB, T0);
    await mark(f.owner, a1, [[f.an, "present"]], T0);
    await mark(f.owner, b1, [[dung, "absent"]], T0);

    const view = await overview(f.owner, f.courseId, "all");
    expect(view.selected).toBe("all");
    expect(view.meetings).toEqual([]);
    expect(view.meetingCount).toBe(3);
    expect(view.rows).toHaveLength(4);
    expect(rowOf(view.rows, f.an)).toMatchObject({ sectionLabel: "Lớp A", cells: [], present: 1 });
    expect(rowOf(view.rows, dung)).toMatchObject({ sectionLabel: "Lớp B", cells: [], absent: 1, attendedRate: 0 });
  });
});

describe("nhóm mặc định", () => {
  it("khoá chưa chia lớp vào thẳng Cả khoá", async () => {
    const owner = await makeUser("qr-ov-unsplit-o@e.com");
    const { courseId } = await createCourse(owner, { title: "t unsplit", description: "d", slug: "qr-ov-unsplit" });
    const sectionId = await resolveDefaultSectionId(courseId, prisma);
    const sv = await makeUser("qr-ov-unsplit-sv@e.com", "Sinh Viên");
    await prisma.enrollment.create({ data: { userId: sv, courseId, sectionId, courseVersion: 1 } });

    const view = await overview(owner, courseId);
    expect(view.sections).toEqual([{ id: sectionId, label: "Cả khoá" }]);
    expect(view.selected).toBe(sectionId);
    expect(view.rows.map((r) => r.userId)).toEqual([sv]);
    expect((await overview(owner, courseId, "all")).selected).toBe(sectionId);
  });

  it("nhóm mặc định rỗng không hiện; còn người thì hiện cuối danh sách là Chưa xếp lớp", async () => {
    const f = await setupQr("ov-default");
    const def = await resolveDefaultSectionId(f.courseId, prisma);
    expect((await overview(f.owner, f.courseId)).sections.map((s) => s.label)).toEqual(["Lớp A"]);

    const sv = await makeUser("qr-ov-default-sv@e.com", "Sót Lại");
    await prisma.enrollment.create({ data: { userId: sv, courseId: f.courseId, sectionId: def, courseVersion: 1 } });
    expect((await overview(f.owner, f.courseId)).sections.map((s) => s.label)).toEqual(["Lớp A", "Chưa xếp lớp"]);
  });

  it("khoá chưa có lớp nào dùng được thì trả rỗng", async () => {
    const owner = await makeUser("qr-ov-none-o@e.com");
    const { courseId } = await createCourse(owner, { title: "t none", description: "d", slug: "qr-ov-none" });
    expect(await overview(owner, courseId)).toMatchObject({ sections: [], selected: null, rows: [], meetings: [] });
  });
});

describe("quyền", () => {
  it("giảng viên chỉ dạy chỉ thấy lớp được xếp, kể cả khi đổi ?lop=", async () => {
    const f = await setupQr("ov-teach");
    const { sectionB, dung } = await addSectionB(f, "ov-teach");
    const def = await resolveDefaultSectionId(f.courseId, prisma);
    const sv = await makeUser("qr-ov-teach-sv@e.com", "Sót Lại");
    await prisma.enrollment.create({ data: { userId: sv, courseId: f.courseId, sectionId: def, courseVersion: 1 } });
    const teacher = await addTeacher(f.courseId, "ov-teach");
    await prisma.courseSection.update({ where: { id: f.sectionId }, data: { instructorId: teacher } });

    for (const asked of [undefined, "all"]) {
      const view = await overview(teacher, f.courseId, asked);
      expect(view.sections.map((s) => s.id)).toEqual([f.sectionId]);
      expect(view.rows.map((r) => r.userId)).not.toContain(dung);
      expect(view.rows.map((r) => r.userId)).not.toContain(sv);
    }
    await expect(overview(teacher, f.courseId, sectionB)).rejects.toMatchObject({ code: "section_not_found" });
    await expect(overview(teacher, f.courseId, def)).rejects.toMatchObject({ code: "section_not_found" });
  });

  it("id lớp của khoá khác bị từ chối", async () => {
    const f = await setupQr("ov-cross");
    const other = await setupQr("ov-cross2");
    await expect(overview(f.owner, f.courseId, other.sectionId)).rejects.toMatchObject({ code: "section_not_found" });
  });

  it("sinh viên và giảng viên khoá khác bị từ chối", async () => {
    const f = await setupQr("ov-deny");
    const other = await setupQr("ov-deny2");
    await expect(overview(f.an, f.courseId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(overview(other.owner, f.courseId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(overview(f.owner, "khong-co")).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("ô nào sửa tay được", () => {
  const locks = (view: Awaited<ReturnType<typeof overview>>) => view.meetings.map((m) => [m.id, m.lock]);

  it("quá 7 ngày thì khoá, trong hạn thì sửa được, buổi còn xa giờ học thì chưa mở", async () => {
    const f = await setupQr("ov-lock");
    const old = await addMeeting(f.sectionId, later(-2 * DAY));
    const open = await addMeeting(f.sectionId, T0);
    const far = await addMeeting(f.sectionId, later(8 * DAY));
    await prisma.studentAttendance.create({ data: { meetingId: far, userId: f.an, status: "present", markedById: f.owner, markedAt: NOW } });

    expect(locks(await overview(f.owner, f.courseId, f.sectionId))).toEqual([
      [old, "closed"],
      [open, null],
      [far, "not_open"],
    ]);
  });

  it("giảng viên chỉ dạy: buổi xếp người khác bị khoá, đúng như quyền ghi thật", async () => {
    const f = await setupQr("ov-lock-teach");
    const teacher = await addTeacher(f.courseId, "ov-lock-teach");
    await prisma.courseSection.update({ where: { id: f.sectionId }, data: { instructorId: teacher } });
    const mine = await addMeeting(f.sectionId, T0);
    const theirs = await addMeeting(f.sectionId, later(DAY));
    await prisma.classMeeting.update({ where: { id: theirs }, data: { plannedTeacherId: f.owner } });

    expect(locks(await overview(teacher, f.courseId, f.sectionId))).toEqual([
      [mine, null],
      [theirs, "not_assigned"],
    ]);
    expect(locks(await overview(f.owner, f.courseId, f.sectionId))).toEqual([
      [mine, null],
      [theirs, null],
    ]);
    await expect(mark(teacher, mine, [[f.an, "absent"]], NOW)).resolves.toEqual({ changed: 1 });
    await expect(mark(teacher, theirs, [[f.an, "absent"]], NOW)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("điểm quiz trong ô", () => {
  it("lượt đã đóng cho điểm, kể cả bài không đạt; đang làm hoặc không làm thì không có", async () => {
    const f = await setupQr("ov-score");
    const { sessionId } = await openOne(f, { minCorrect: 1 });
    await takeQr(sessionId, f.an, "a");
    await takeQr(sessionId, f.binh, "b", T0, false);
    await joinQr(sessionId, f.chi, "c");

    const view = await overview(f.owner, f.courseId, f.sectionId, later(2000));
    expect(rowOf(view.rows, f.an)).toMatchObject({ cells: ["present"], scores: [{ correct: 1, total: 1 }] });
    expect(rowOf(view.rows, f.binh)).toMatchObject({ cells: [null], scores: [{ correct: 0, total: 1 }] });
    expect(rowOf(view.rows, f.chi)).toMatchObject({ cells: [null], scores: [null] });
    // Khoá một lớp không có chế độ "all": thêm lớp thứ hai rồi mới xem tất cả.
    await addSectionB(f, "ov-score");
    expect(rowOf((await overview(f.owner, f.courseId, "all", later(2000))).rows, f.an).scores).toEqual([]);
  });

  it("buổi mở quiz hai lần: lấy lượt đạt; buổi không có quiz thì không có điểm", async () => {
    const f = await setupQr("ov-score2");
    const plain = await addMeeting(f.sectionId, later(-DAY));
    const first = await openOne(f, { minCorrect: 1 });
    await takeQr(first.sessionId, f.an, "a", T0, false);
    await endQrSession(f.owner, first.sessionId, prisma, later(5000));
    const second = await openOne(f, { minCorrect: 1 }, later(MIN));
    expect(second.meetingId).toBe(first.meetingId);
    await takeQr(second.sessionId, f.an, "a", later(MIN));

    const view = await overview(f.owner, f.courseId, f.sectionId);
    expect(view.meetings.map((m) => m.id)).toEqual([plain, first.meetingId]);
    expect(rowOf(view.rows, f.an).scores).toEqual([null, { correct: 1, total: 1 }]);
  });

  it("buổi không xếp mình dạy thì không lộ điểm quiz, như màn theo dõi quiz", async () => {
    const f = await setupQr("ov-score-teach");
    const teacher = await addTeacher(f.courseId, "ov-score-teach");
    await prisma.courseSection.update({ where: { id: f.sectionId }, data: { instructorId: teacher } });
    const { sessionId, meetingId } = await openOne(f);
    await takeQr(sessionId, f.an, "a");
    await prisma.classMeeting.update({ where: { id: meetingId }, data: { plannedTeacherId: f.owner } });

    const view = await overview(teacher, f.courseId, f.sectionId, later(2000));
    expect(rowOf(view.rows, f.an)).toMatchObject({ cells: ["present"], scores: [null] });
    expect(rowOf((await overview(f.owner, f.courseId, f.sectionId, later(2000))).rows, f.an).scores).toEqual([{ correct: 1, total: 1 }]);
  });
});
