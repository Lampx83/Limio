import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { createCourse } from "../courses";
import { createCourseSection } from "../sections";
import { registerUser } from "../../auth/register";

const BASE = "http://localhost:3000";

async function makeUser(email: string) {
  return (await registerUser({ email, password: "password1234", displayName: email }, BASE)).userId;
}

async function setup(tag: string) {
  const owner = await makeUser(`qs-${tag}-o@e.com`);
  const a = await makeUser(`qs-${tag}-a@e.com`);
  const b = await makeUser(`qs-${tag}-b@e.com`);
  const { courseId } = await createCourse(owner, { title: `t ${tag}`, description: "d", slug: `qs-${tag}` });
  const section = await createCourseSection(owner, courseId, { name: "Lớp A" });
  const meeting = await prisma.classMeeting.create({
    data: { sectionId: section.id, startsAt: new Date("2026-12-07T01:00:00Z"), endsAt: new Date("2026-12-07T03:00:00Z") },
  });
  return { owner, a, b, meetingId: meeting.id, meeting };
}

const newSession = (meetingId: string, openedById: string, endedAt: Date | null) =>
  prisma.qrAttendanceSession.create({
    data: { meetingId, openedById, secret: "k", settings: {}, questions: [], intakeClosesAt: new Date("2026-12-07T01:05:00Z"), endedAt },
  });

describe("dữ liệu điểm danh QR", () => {
  it("buổi và dòng điểm danh có giá trị mặc định mới", async () => {
    const t = await setup("default");
    expect(t.meeting.adhoc).toBe(false);
    const row = await prisma.studentAttendance.create({ data: { meetingId: t.meetingId, userId: t.a, status: "present" } });
    expect(row.method).toBe("manual");
  });

  it("một máy chỉ thuộc một người trong một buổi", async () => {
    const t = await setup("device");
    await prisma.qrAttendanceDevice.create({ data: { meetingId: t.meetingId, deviceHash: "h", userId: t.a } });
    await expect(
      prisma.qrAttendanceDevice.create({ data: { meetingId: t.meetingId, deviceHash: "h", userId: t.b } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("mỗi buổi chỉ một phiên chưa kết thúc", async () => {
    const t = await setup("running");
    await newSession(t.meetingId, t.owner, null);
    await expect(newSession(t.meetingId, t.owner, null)).rejects.toMatchObject({ code: "P2002" });
    await expect(newSession(t.meetingId, t.owner, new Date())).resolves.toBeTruthy();
  });
});
