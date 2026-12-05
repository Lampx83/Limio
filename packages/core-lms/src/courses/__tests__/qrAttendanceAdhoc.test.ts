/**
 * CENTER.C2-QR — buổi tự tạo cho điểm danh QR không được làm lệch lịch dạy, giáo trình, đối chiếu giáo viên.
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { markAllPresent, markAttendance } from "../attendance";
import { getClassSchedule, setClassSchedule } from "../classSchedule";
import { vnDateTime } from "../classScheduleCalc";
import { createCourse } from "../courses";
import { createCourseSection } from "../sections";
import { getSectionScheduleSummaries } from "../scheduleSummary";
import { listMyCheckIns } from "../teacherCheckIn";
import { registerUser } from "../../auth/register";

const BASE = "http://localhost:3000";
const PLAN = { startDate: "2026-11-03", totalMeetings: 4, slots: [{ weekday: 2, startTime: "18:30", durationMin: 120, room: "B2" }] };
const SETUP_NOW = new Date("2026-10-23T03:00:00.000Z");
const OPEN_NOW = vnDateTime("2026-11-03", "18:15");

async function makeUser(email: string) {
  return (await registerUser({ email, password: "password1234", displayName: email }, BASE)).userId;
}

async function setup(tag: string) {
  const owner = await makeUser(`qa-${tag}-o@e.com`);
  const { courseId } = await createCourse(owner, { title: `t ${tag}`, description: "d", slug: `qa-${tag}` });
  const section = await createCourseSection(owner, courseId, { name: "Lớp A" });
  const an = await makeUser(`qa-${tag}-an@e.com`);
  await prisma.enrollment.create({ data: { userId: an, courseId, sectionId: section.id, courseVersion: 1 } });
  return { owner, courseId, sectionId: section.id, an };
}

function addAdhoc(sectionId: string, day: string) {
  const startsAt = vnDateTime(day, "07:00");
  return prisma.classMeeting.create({ data: { sectionId, startsAt, endsAt: new Date(startsAt.getTime() + 150 * 60_000), adhoc: true } });
}

const realMeetings = (sectionId: string) =>
  prisma.classMeeting.findMany({ where: { sectionId, adhoc: false }, orderBy: { startsAt: "asc" } });

describe("buổi tự tạo không làm lệch lịch", () => {
  it("Q21: đặt lịch sau khi có buổi tự tạo vẫn ra đủ 4 buổi số 1..4, buổi tự tạo không có số", async () => {
    const t = await setup("seq");
    const adhoc = await addAdhoc(t.sectionId, "2026-10-27");
    await setClassSchedule(t.owner, t.sectionId, PLAN, prisma, SETUP_NOW);

    // Lần đặt lịch đầu tiên vẫn sinh cả buổi đã qua: buổi tự tạo không biến lớp thành "đã có buổi".
    expect((await realMeetings(t.sectionId)).map((m) => m.seq)).toEqual([1, 2, 3, 4]);
    expect((await prisma.classMeeting.findUniqueOrThrow({ where: { id: adhoc.id } })).seq).toBeNull();
    const detail = await getClassSchedule(t.owner, t.sectionId);
    expect(detail.countedMeetings).toBe(4);
    expect(detail.shortBy).toBe(0);
    expect(detail.meetings.find((m) => m.id === adhoc.id)?.adhoc).toBe(true);
  });

  it("buổi tự tạo không làm lớp thành 'đã có lịch' ở tóm tắt lớp", async () => {
    const t = await setup("summary");
    await addAdhoc(t.sectionId, "2026-10-27");
    expect((await getSectionScheduleSummaries(t.owner, t.courseId))[t.sectionId]!.hasSchedule).toBe(false);
  });

  it("buổi tự tạo không vào đối chiếu lịch dạy của giáo viên", async () => {
    const t = await setup("recon");
    await prisma.courseSection.update({ where: { id: t.sectionId }, data: { instructorId: t.owner } });
    await addAdhoc(t.sectionId, "2026-10-27");
    expect(await listMyCheckIns(t.owner, { from: "2026-10-26", to: "2026-10-28" }, SETUP_NOW)).toEqual([]);
  });

  it("áp lại lịch không xoá buổi đã có phiên QR dù chưa ai được ghi", async () => {
    const t = await setup("keep");
    await setClassSchedule(t.owner, t.sectionId, PLAN, prisma, SETUP_NOW);
    const target = (await realMeetings(t.sectionId))[1]!;
    await prisma.qrAttendanceSession.create({
      data: { meetingId: target.id, secret: "k", settings: {}, questions: [], intakeClosesAt: SETUP_NOW, endedAt: SETUP_NOW },
    });
    const thursdays = { ...PLAN, slots: [{ weekday: 4, startTime: "18:30", durationMin: 120, room: "B2" }] };
    await setClassSchedule(t.owner, t.sectionId, thursdays, prisma, SETUP_NOW);

    expect(await prisma.classMeeting.findUnique({ where: { id: target.id } })).not.toBeNull();
  });
});

describe("phương thức điểm danh", () => {
  async function withBulkRow(tag: string) {
    const t = await setup(tag);
    await setClassSchedule(t.owner, t.sectionId, PLAN, prisma, SETUP_NOW);
    const meetingId = (await realMeetings(t.sectionId))[0]!.id;
    await prisma.studentAttendance.create({ data: { meetingId, userId: t.an, status: "absent", method: "bulk_absent" } });
    const row = () => prisma.studentAttendance.findUniqueOrThrow({ where: { meetingId_userId: { meetingId, userId: t.an } } });
    return { ...t, meetingId, row };
  }

  it("giảng viên đổi trạng thái thì dòng về manual", async () => {
    const t = await withBulkRow("m-status");
    await markAttendance(t.owner, t.meetingId, { entries: [{ userId: t.an, status: "excused" }] }, prisma, OPEN_NOW);
    expect((await t.row()).method).toBe("manual");
  });

  it("giảng viên chỉ thêm ghi chú cũng đưa dòng về manual", async () => {
    const t = await withBulkRow("m-note");
    await markAttendance(t.owner, t.meetingId, { entries: [{ userId: t.an, status: "absent", note: "ốm" }] }, prisma, OPEN_NOW);
    expect((await t.row()).method).toBe("manual");
  });

  it("'Có mặt cả lớp' không đụng dòng đã ghi vắng", async () => {
    const t = await withBulkRow("m-all");
    await markAllPresent(t.owner, t.meetingId, prisma, OPEN_NOW);
    expect(await t.row()).toMatchObject({ status: "absent", method: "bulk_absent" });
  });
});
