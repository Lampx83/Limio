import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { registerUser } from "../../auth/register";
import { createCourse } from "../../courses/courses";
import { enrollInCourse } from "../../learning/enroll";
import {
  autoSubmitExpiredAttemptsMarkOnly,
  createExam,
  createOralMaterialTopicList,
  extendOralAttempts,
  publishExam,
  startOralExamAttempt,
} from "../";
import { openForEnrolled } from "../../test/openForEnrolled";

const BASE = "http://localhost:3000";

async function setup(slug: string, learners = 1) {
  const owner = await registerUser(
    { email: `oex-o-${slug}@e.com`, password: "password1234", displayName: "O" },
    BASE,
  );
  const course = await createCourse(owner.userId, {
    title: `Course ${slug}`,
    description: "x",
    slug: `oex-course-${slug}`,
  });
  await prisma.course.update({
    where: { id: course.courseId },
    data: { status: "published", publishedAt: new Date() },
  });
  const now = Date.now();
  const { examId } = await createExam(owner.userId, course.courseId, {
    title: `Vấn đáp ${slug}`,
    durationMin: 20,
    openAt: new Date(now - 60_000),
    closeAt: new Date(now + 7 * 24 * 60 * 60_000),
    kind: "oral",
  });
  await createOralMaterialTopicList(owner.userId, examId, { title: "Chủ đề", text: "x" });
  await publishExam(owner.userId, examId);
  await openForEnrolled(owner.userId, examId);

  const learnerIds: string[] = [];
  const attemptIds: string[] = [];
  for (let i = 0; i < learners; i++) {
    const learner = await registerUser(
      { email: `oex-l${i}-${slug}@e.com`, password: "password1234", displayName: `L${i}` },
      BASE,
    );
    await enrollInCourse(learner.userId, course.courseId);
    const { attemptId } = await startOralExamAttempt(learner.userId, examId);
    learnerIds.push(learner.userId);
    attemptIds.push(attemptId);
  }

  return { ownerId: owner.userId, examId, learnerIds, attemptIds };
}

const load = (id: string) => prisma.examAttempt.findUniqueOrThrow({ where: { id } });

async function extensionEvents(attemptId: string) {
  const events = await prisma.learningEvent.findMany({
    where: { eventType: "exam.attempt.extended" },
  });
  return events.filter((e) => (e.payload as { attemptId?: string }).attemptId === attemptId);
}

describe("extendOralAttempts — cộng giờ cho vấn đáp AI", () => {
  it("cộng cho một lượt đang thi và ghi sự kiện", async () => {
    const s = await setup("one");
    const attemptId = s.attemptIds[0]!;
    const before = await load(attemptId);

    const r = await extendOralAttempts(s.ownerId, s.examId, { minutes: 5, attemptId });

    const after = await load(attemptId);
    expect(after.durationSec).toBe(before.durationSec + 300);
    expect(r.extended).toEqual([
      {
        attemptId,
        durationSec: after.durationSec,
        expiresAt: after.startedAt.getTime() + after.durationSec * 1000,
      },
    ]);

    const events = await extensionEvents(attemptId);
    expect(events).toHaveLength(1);
    expect(events[0]!.userId).toBe(s.ownerId);
    expect(events[0]!.payload).toMatchObject({
      examId: s.examId,
      learnerUserId: s.learnerIds[0],
      addedMinutes: 5,
      newDurationSec: after.durationSec,
    });
  });

  it("lượt đã quá hạn nhưng chưa đóng: tính từ lúc bấm, cron không đóng nữa", async () => {
    const s = await setup("lapsed");
    const attemptId = s.attemptIds[0]!;
    // Hạn 20 phút, bắt đầu 30 phút trước: quá hạn 10 phút.
    await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { startedAt: new Date(Date.now() - 30 * 60_000) },
    });

    const r = await extendOralAttempts(s.ownerId, s.examId, { minutes: 2, attemptId });

    const remainingSec = (r.extended[0]!.expiresAt - Date.now()) / 1000;
    expect(remainingSec).toBeGreaterThan(110);
    expect(remainingSec).toBeLessThanOrEqual(121);
    await autoSubmitExpiredAttemptsMarkOnly();
    expect((await load(attemptId)).status).toBe("in_progress");
  });

  it("không nhận attemptId: cộng cho mọi lượt đang thi, bỏ qua lượt đã nộp", async () => {
    const s = await setup("all", 3);
    const [a, b, done] = s.attemptIds as [string, string, string];
    await prisma.examAttempt.update({
      where: { id: done },
      data: { status: "submitted", submittedAt: new Date() },
    });
    const doneBefore = await load(done);

    const r = await extendOralAttempts(s.ownerId, s.examId, { minutes: 10 });

    expect(r.extended.map((e) => e.attemptId).sort()).toEqual([a, b].sort());
    expect((await load(a)).durationSec).toBe(20 * 60 + 600);
    expect((await load(done)).durationSec).toBe(doneBefore.durationSec);
    expect(await extensionEvents(done)).toHaveLength(0);
  });

  it("lượt đã nộp thì không cộng được", async () => {
    const s = await setup("done");
    const attemptId = s.attemptIds[0]!;
    await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { status: "auto_submitted", submittedAt: new Date() },
    });

    await expect(
      extendOralAttempts(s.ownerId, s.examId, { minutes: 5, attemptId }),
    ).rejects.toMatchObject({ code: "attempt_not_in_progress" });
  });

  it("chỉ nhận 2, 5 hoặc 10 phút", async () => {
    const s = await setup("minutes");

    for (const minutes of [0, 7, 30, -5, 2.5]) {
      await expect(
        extendOralAttempts(s.ownerId, s.examId, { minutes }),
      ).rejects.toMatchObject({ code: "validation_failed" });
    }
    expect((await load(s.attemptIds[0]!)).durationSec).toBe(20 * 60);
  });

  it("người không được sửa đề thì không cộng được", async () => {
    const s = await setup("authz");

    await expect(
      extendOralAttempts(s.learnerIds[0]!, s.examId, { minutes: 5 }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect((await load(s.attemptIds[0]!)).durationSec).toBe(20 * 60);
  });

  it("lượt của đề khác thì báo không tìm thấy", async () => {
    const s = await setup("mine");
    const other = await setup("theirs");

    await expect(
      extendOralAttempts(s.ownerId, s.examId, { minutes: 5, attemptId: other.attemptIds[0]! }),
    ).rejects.toMatchObject({ code: "attempt_not_found" });
    expect((await load(other.attemptIds[0]!)).durationSec).toBe(20 * 60);
  });
});
