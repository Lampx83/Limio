/**
 * CENTER.C2-QR — màn theo dõi, nhãn "nên kiểm tra", ghi vắng và dữ liệu trang lớp (Q15, Q17, Q22, Q23).
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { markAttendance } from "../attendance";
import { createCourse } from "../courses";
import { resolveDefaultSectionId } from "../../learning/enroll";
import { getQrMonitor, getUnassignedAttendanceEntry, listSectionAttendedMeetings, markRemainingAbsent, type QrMonitorRow } from "../qrAttendance/monitor";
import { endQrSession, getQrProjector } from "../qrAttendance/sessions";
import { MIN, T0, addTeacher, joinQr, later, makeUser, openOne, setupQr, takeQr } from "./qrFixture";

const DAY = 24 * 60 * MIN;
const monitor = (owner: string, sessionId: string, now: Date) => getQrMonitor(owner, sessionId, prisma, now);
const ids = (rows: QrMonitorRow[]) => rows.map((r) => r.userId);

async function rowOf(owner: string, sessionId: string, userId: string, now: Date): Promise<QrMonitorRow> {
  const g = (await monitor(owner, sessionId, now)).groups;
  return [...g.present, ...g.working, ...g.failed, ...g.notScanned].find((r) => r.userId === userId)!;
}

describe("nhãn nên kiểm tra", () => {
  it("Q15: thử dùng chung máy đánh dấu cả hai người", async () => {
    const f = await setupQr("m-shared");
    const { sessionId } = await openOne(f);
    await joinQr(sessionId, f.an, "chung");
    await expect(joinQr(sessionId, f.binh, "chung")).rejects.toMatchObject({ code: "device_taken" });
    expect((await rowOf(f.owner, sessionId, f.an, T0)).flags).toEqual(["shared_device_attempt"]);
    expect((await rowOf(f.owner, sessionId, f.binh, T0)).flags).toEqual(["shared_device_attempt"]);
    expect((await rowOf(f.owner, sessionId, f.chi, T0)).flags).toEqual([]);
    expect((await getQrProjector(f.owner, sessionId, prisma, T0)).counts.toCheck).toBe(2);
  });

  it("Q15: máy lạ và máy của người khác, chỉ tính theo lịch sử trước đó", async () => {
    const f = await setupQr("m-history");
    const first = await openOne(f);
    await takeQr(first.sessionId, f.an, "x");
    expect((await rowOf(f.owner, first.sessionId, f.an, later(MIN))).flags).toEqual([]);
    await endQrSession(f.owner, first.sessionId, prisma, later(MIN));

    const nextDay = later(DAY);
    const second = await openOne(f, undefined, nextDay);
    await takeQr(second.sessionId, f.an, "y", nextDay);
    await takeQr(second.sessionId, f.binh, "x", nextDay);
    await takeQr(second.sessionId, f.chi, "z", nextDay);
    const at = later(MIN, nextDay);
    expect((await rowOf(f.owner, second.sessionId, f.an, at)).flags).toEqual(["new_device"]);
    expect((await rowOf(f.owner, second.sessionId, f.binh, at)).flags).toEqual(["other_persons_device"]);
    expect((await rowOf(f.owner, second.sessionId, f.chi, at)).flags).toEqual([]);
    expect((await rowOf(f.owner, first.sessionId, f.an, at)).flags).toEqual([]);

    const projector = await getQrProjector(f.owner, second.sessionId, prisma, at);
    expect(projector.counts).toEqual({ roster: 3, present: 3, working: 0, toCheck: 2 });
    for (const name of ["Nguyễn", "Bình", "Lê"]) expect(JSON.stringify(projector)).not.toContain(name);
  });
});

describe("bốn nhóm", () => {
  it("nhóm, số câu đúng và mâu thuẫn", async () => {
    const f = await setupQr("m-groups");
    const dung = await makeUser("qr-m-groups-d@e.com", "Dũng Vũ");
    await prisma.enrollment.create({ data: { userId: dung, courseId: f.courseId, sectionId: f.sectionId, courseVersion: 1, enrolledAt: later(-DAY) } });
    const em = await makeUser("qr-m-groups-e@e.com", "Em Đỗ");
    await prisma.enrollment.create({ data: { userId: em, courseId: f.courseId, sectionId: f.sectionId, courseVersion: 1, enrolledAt: later(-DAY) } });
    const { sessionId, meetingId } = await openOne(f, { minCorrect: 1, durationSec: 600 });
    await markAttendance(f.owner, meetingId, { entries: [{ userId: dung, status: "absent" }] }, prisma, T0);
    await takeQr(sessionId, f.an, "m1");
    await joinQr(sessionId, f.binh, "m2");
    await takeQr(sessionId, f.chi, "m3", T0, false);
    await takeQr(sessionId, dung, "m4");

    const view = await monitor(f.owner, sessionId, later(2000));
    expect(view.session).toMatchObject({ id: sessionId, meetingId, sectionId: f.sectionId, courseId: f.courseId, sectionLabel: "Lớp A", phase: "open", settings: { minCorrect: 1 } });
    expect(view.session.intakeRemainingMs).toBe(5 * MIN - 2000);
    expect(view.groups.present).toEqual([{ userId: f.an, displayName: "An Nguyễn", status: "present", correctCount: 1, total: 1, flags: [], conflict: false }]);
    expect(view.groups.working).toEqual([{ userId: f.binh, displayName: "Bình Trần", status: null, correctCount: null, total: 1, flags: [], conflict: false }]);
    expect(view.groups.failed.map((r) => [r.userId, r.status, r.correctCount, r.conflict])).toEqual([
      [f.chi, null, 0, false],
      [dung, "absent", 1, true],
    ]);
    expect(ids(view.groups.notScanned)).toEqual([em]);
    expect(view.groups.notScanned[0]).toMatchObject({ correctCount: null, total: null });
    expect([view.unmarked, view.canMarkAbsent]).toEqual([[], false]);
    await expect(monitor(f.an, sessionId, T0)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("ghi vắng", () => {
  it("Q23: sau khi kết thúc, ghi vắng đúng người chưa có dòng và đúng người được xác nhận", async () => {
    const f = await setupQr("m-absent");
    const { sessionId, meetingId } = await openOne(f);
    await takeQr(sessionId, f.an, "m1");
    await endQrSession(f.owner, sessionId, prisma, later(MIN));
    const view = await monitor(f.owner, sessionId, later(2 * MIN));
    expect(view.unmarked).toEqual([
      { userId: f.binh, displayName: "Bình Trần" },
      { userId: f.chi, displayName: "Chi Lê" },
    ]);
    expect(view.canMarkAbsent).toBe(true);

    const mark = (userIds: string[]) => markRemainingAbsent(f.owner, meetingId, { userIds }, prisma, later(3 * MIN));
    expect(await mark([f.binh])).toEqual({ marked: 1 });
    expect(await prisma.studentAttendance.count({ where: { meetingId, userId: f.chi } })).toBe(0);
    expect(await mark([f.an, f.binh, f.chi, f.outsider])).toEqual({ marked: 1 });
    const rows = await prisma.studentAttendance.findMany({ where: { meetingId } });
    expect(Object.fromEntries(rows.map((r) => [r.userId, `${r.status}/${r.method}`]))).toEqual({
      [f.an]: "present/qr",
      [f.binh]: "absent/bulk_absent",
      [f.chi]: "absent/bulk_absent",
    });
    const events = await prisma.learningEvent.findMany({ where: { courseId: f.courseId, eventType: "attendance.student.marked" } });
    const bulk = events.filter((e) => (e.payload as { method: string }).method === "bulk_absent");
    expect(bulk.map((e) => e.userId).sort()).toEqual([f.binh, f.chi].sort());
    expect(bulk[0]!.payload).toMatchObject({ status: "absent", previousStatus: null, markedById: f.owner });
  });

  it("Q23: còn phiên đang chạy, chưa có phiên nào, người vào sau, quá hạn sửa, buổi huỷ", async () => {
    const f = await setupQr("m-guards");
    const { sessionId, meetingId } = await openOne(f);
    const mark = (now: Date, actor = f.owner, id = meetingId) => markRemainingAbsent(actor, id, { userIds: [f.an] }, prisma, now);
    await expect(mark(later(MIN))).rejects.toMatchObject({ code: "session_running" });

    const bare = await prisma.classMeeting.create({ data: { sectionId: f.sectionId, startsAt: T0, endsAt: later(MIN) } });
    await expect(mark(later(MIN), f.owner, bare.id)).rejects.toMatchObject({ code: "no_ended_session" });
    await expect(mark(later(MIN), f.owner, "khong-co")).rejects.toMatchObject({ code: "meeting_not_found" });
    await expect(mark(later(MIN), f.outsider)).rejects.toMatchObject({ code: "forbidden" });
    await expect(mark(later(MIN), await addTeacher(f.courseId, "m-guards"))).rejects.toMatchObject({ code: "forbidden" });

    await endQrSession(f.owner, sessionId, prisma, later(2 * MIN));
    const late = await makeUser("qr-m-guards-late@e.com", "Vào Sau");
    await prisma.enrollment.create({ data: { userId: late, courseId: f.courseId, sectionId: f.sectionId, courseVersion: 1, enrolledAt: later(3 * MIN) } });
    expect(ids((await monitor(f.owner, sessionId, later(4 * MIN))).unmarked as unknown as QrMonitorRow[])).not.toContain(late);
    expect(await markRemainingAbsent(f.owner, meetingId, { userIds: [late] }, prisma, later(4 * MIN))).toEqual({ marked: 0 });

    const expired = later(8 * DAY);
    expect((await monitor(f.owner, sessionId, expired)).canMarkAbsent).toBe(false);
    await expect(mark(expired)).rejects.toMatchObject({ code: "attendance_closed" });
    await prisma.classMeeting.update({ where: { id: meetingId }, data: { status: "cancelled" } });
    await expect(mark(later(5 * MIN))).rejects.toMatchObject({ code: "meeting_cancelled" });
  });

  it("phiên hết hạn tự nhiên cũng ghi vắng được, không cần bấm Kết thúc", async () => {
    const f = await setupQr("m-natural");
    const { sessionId, meetingId } = await openOne(f);
    expect(await markRemainingAbsent(f.owner, meetingId, { userIds: [f.an] }, prisma, later(20 * MIN))).toEqual({ marked: 1 });
    expect((await monitor(f.owner, sessionId, later(21 * MIN))).session.phase).toBe("ended");
  });
});

describe("dữ liệu trang lớp", () => {
  it("Q17: liệt kê buổi tự tạo và buổi đã điểm danh, mới nhất trước", async () => {
    const f = await setupQr("m-list");
    const { sessionId, meetingId } = await openOne(f);
    await takeQr(sessionId, f.an, "m1");
    const older = await prisma.classMeeting.create({ data: { sectionId: f.sectionId, seq: 1, startsAt: later(-DAY), endsAt: later(-DAY + MIN) } });
    await prisma.studentAttendance.create({ data: { meetingId: older.id, userId: f.an, status: "present" } });
    await prisma.classMeeting.create({ data: { sectionId: f.sectionId, seq: 2, startsAt: later(DAY), endsAt: later(DAY + MIN) } });
    expect(await listSectionAttendedMeetings(f.owner, f.sectionId, prisma)).toEqual([
      { id: meetingId, startsAt: T0.toISOString(), adhoc: true, seq: null, marked: 1, lastQrSessionId: sessionId },
      { id: older.id, startsAt: later(-DAY).toISOString(), adhoc: false, seq: 1, marked: 1, lastQrSessionId: null },
    ]);
    await expect(listSectionAttendedMeetings(f.outsider, f.sectionId, prisma)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("Q22: lối vào của nhóm chưa xếp lớp", async () => {
    const owner = await makeUser("qr-m-default-o@e.com");
    const { courseId } = await createCourse(owner, { title: "t m-default", description: "d", slug: "qr-m-default" });
    expect(await getUnassignedAttendanceEntry(owner, courseId, prisma)).toBeNull();

    const sectionId = await resolveDefaultSectionId(courseId, prisma);
    const hoc = await makeUser("qr-m-default-h@e.com", "Học Viên");
    await prisma.enrollment.create({ data: { userId: hoc, courseId, sectionId, courseVersion: 1 } });
    expect(await getUnassignedAttendanceEntry(owner, courseId, prisma)).toEqual({ sectionId, unassigned: 1, hasData: false, hasOtherSections: false });
    const teacher = await addTeacher(courseId, "m-default");
    expect(await getUnassignedAttendanceEntry(teacher, courseId, prisma)).toBeNull();
    expect(await getUnassignedAttendanceEntry(hoc, courseId, prisma)).toBeNull();

    await prisma.classMeeting.create({ data: { sectionId, startsAt: T0, endsAt: later(MIN), adhoc: true } });
    const other = await prisma.courseSection.create({ data: { courseId, name: "Lớp B" } });
    await prisma.enrollment.updateMany({ where: { userId: hoc, courseId }, data: { sectionId: other.id } });
    expect(await getUnassignedAttendanceEntry(owner, courseId, prisma)).toEqual({ sectionId, unassigned: 0, hasData: true, hasOtherSections: true });
    expect(await listSectionAttendedMeetings(owner, sectionId, prisma)).toHaveLength(1);
  });
});
