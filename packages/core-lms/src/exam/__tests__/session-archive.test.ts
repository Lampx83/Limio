import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { registerUser } from "../../auth/register";
import { createCourse } from "../../courses/courses";
import {
  countArchivedExamRuns,
  createExam,
  createExamQuestion,
  listExamRuns,
  setManualSessionOpen,
  shareExamLink,
  updateExamSession,
} from "../";

const BASE = "http://localhost:3000";

async function setup(slug: string) {
  const owner = await registerUser(
    { email: `arch-${slug}@e.com`, password: "password1234", displayName: "GV" },
    BASE,
  );
  const course = await createCourse(owner.userId, {
    title: `C ${slug}`,
    description: "x",
    slug: `arch-course-${slug}`,
  });
  await prisma.course.update({
    where: { id: course.courseId },
    data: { status: "published", publishedAt: new Date() },
  });
  const { examId } = await createExam(owner.userId, course.courseId, {
    title: `Đề ${slug}`,
    durationMin: 20,
  });
  await createExamQuestion(owner.userId, examId, {
    type: "mcq",
    prompt: "Q",
    config: {
      options: [
        { id: "a", label: "A", isCorrect: true },
        { id: "b", label: "B", isCorrect: false },
      ],
    },
    points: 10,
  });
  const shared = await shareExamLink(owner.userId, examId, {});
  return { ownerId: owner.userId, sessionId: shared.sessionId };
}

const ids = (runs: { sessionId: string }[]) => runs.map((r) => r.sessionId);

describe("lưu trữ lần thi ở Lịch sử thi", () => {
  it("ca đang mở không lưu trữ được; đóng rồi thì lưu trữ, ẩn khỏi danh sách chính, hiện ở danh sách lưu trữ", async () => {
    const s = await setup("vong");
    expect(ids(await listExamRuns(s.ownerId))).toContain(s.sessionId);

    // Đang mở: bị từ chối, không đổi gì.
    await expect(updateExamSession(s.ownerId, s.sessionId, { archived: true })).rejects.toThrow();
    expect(ids(await listExamRuns(s.ownerId))).toContain(s.sessionId);

    await setManualSessionOpen(s.ownerId, s.sessionId, false);
    await updateExamSession(s.ownerId, s.sessionId, { archived: true });

    expect(ids(await listExamRuns(s.ownerId))).not.toContain(s.sessionId);
    const archived = await listExamRuns(s.ownerId, { archived: "only" });
    const mine = archived.find((r) => r.sessionId === s.sessionId);
    expect(mine?.archived).toBe(true);
    expect(await countArchivedExamRuns(s.ownerId)).toBe(archived.length);
  });

  it("bỏ lưu trữ đưa ca về danh sách chính", async () => {
    const s = await setup("bo");
    await setManualSessionOpen(s.ownerId, s.sessionId, false);
    await updateExamSession(s.ownerId, s.sessionId, { archived: true });
    await updateExamSession(s.ownerId, s.sessionId, { archived: false });

    const main = await listExamRuns(s.ownerId);
    expect(main.find((r) => r.sessionId === s.sessionId)?.archived).toBe(false);
    expect(ids(await listExamRuns(s.ownerId, { archived: "only" }))).not.toContain(s.sessionId);
  });

  it("ca mang status = archived từ nút cũ cũng tính là đã lưu trữ, và bỏ lưu trữ trả về closed", async () => {
    const s = await setup("cu");
    await setManualSessionOpen(s.ownerId, s.sessionId, false);
    await prisma.examSession.update({ where: { id: s.sessionId }, data: { status: "archived" } });

    expect(ids(await listExamRuns(s.ownerId))).not.toContain(s.sessionId);
    expect(ids(await listExamRuns(s.ownerId, { archived: "only" }))).toContain(s.sessionId);

    await updateExamSession(s.ownerId, s.sessionId, { archived: false });
    const row = await prisma.examSession.findUniqueOrThrow({
      where: { id: s.sessionId },
      select: { status: true, archivedAt: true },
    });
    expect(row.status).toBe("closed");
    expect(row.archivedAt).toBeNull();
    expect(ids(await listExamRuns(s.ownerId))).toContain(s.sessionId);
  });

  it("người ngoài không lưu trữ được, cũng không thấy ca của người khác", async () => {
    const s = await setup("ngoai");
    const other = await registerUser(
      { email: "arch-ngoai-x@e.com", password: "password1234", displayName: "Khác" },
      BASE,
    );
    await setManualSessionOpen(s.ownerId, s.sessionId, false);
    await expect(
      updateExamSession(other.userId, s.sessionId, { archived: true }),
    ).rejects.toThrow();
    expect(ids(await listExamRuns(other.userId, { archived: "only" }))).not.toContain(s.sessionId);
  });
});
