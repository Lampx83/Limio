import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { prisma } from "@feedbackme/db";
import { clampSessionCap } from "../../plans/quota";
import { createCourse } from "../../courses/courses";
import { createExam, createExamQuestion, createFormalSession, publishExam, updateExamSession } from "../";
import { makeTeacher, seedFlagsAndPlans } from "../../plans/__tests__/planFixtures";

describe("clampSessionCap", () => {
  it("tạo mới: có trần gói thì chụp trần, không vượt", () => {
    expect(clampSessionCap(200, 50)).toBe(50);
    expect(clampSessionCap(undefined, 50)).toBe(50);
    expect(clampSessionCap(null, 50)).toBe(50);
    expect(clampSessionCap(20, 50)).toBe(20);
  });
  it("tạo mới: không có trần gói thì giữ nguyên số nhập", () => {
    expect(clampSessionCap(undefined, null)).toBeNull();
    expect(clampSessionCap(200, null)).toBe(200);
  });
  it("sửa: không gửi thì giữ nguyên; gói hạ không làm giảm số đã chụp", () => {
    expect(clampSessionCap(undefined, 50, 300)).toBe(300);
    expect(clampSessionCap(400, 50, 300)).toBe(300);
    expect(clampSessionCap(100, 50, 300)).toBe(100);
    expect(clampSessionCap(undefined, 50, null)).toBeNull();
  });
});

const oldEnv = process.env.PLANS_ENABLED;
beforeEach(async () => {
  process.env.PLANS_ENABLED = "1";
  await prisma.organization.deleteMany();
  await seedFlagsAndPlans();
});
afterEach(() => {
  if (oldEnv === undefined) delete process.env.PLANS_ENABLED;
  else process.env.PLANS_ENABLED = oldEnv;
});

async function setup() {
  const teacher = await makeTeacher("capgv");
  const course = await createCourse(teacher, {
    title: "C cap",
    description: "x",
    slug: `cap-course-${Date.now()}`,
  });
  const { examId } = await createExam(teacher, course.courseId, { title: "Đề cap", durationMin: 20 });
  await createExamQuestion(teacher, examId, {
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
  await publishExam(teacher, examId);
  return { teacher, examId };
}

describe("ca thi chụp số thí sinh tối đa theo gói", () => {
  it("giảng viên Free nhập 200 ⇒ lưu đúng trần gói và ghi người tạo", async () => {
    const { teacher, examId } = await setup();
    const free = await prisma.plan.findUniqueOrThrow({ where: { key: "free" } });
    const planCap = (free.entitlements as Record<string, unknown>)["exam.session.max_candidates"] as number;
    expect(typeof planCap).toBe("number");
    const { id } = await createFormalSession(teacher, { examId, accessMode: "open_code", maxCandidates: planCap + 150 });
    const row = await prisma.examSession.findUniqueOrThrow({ where: { id } });
    expect(row.maxCandidates).toBe(planCap);
    expect(row.createdById).toBe(teacher);

    // Không nhập ⇒ cũng chụp trần gói.
    const { id: id2 } = await createFormalSession(teacher, { examId, accessMode: "open_code" });
    expect((await prisma.examSession.findUniqueOrThrow({ where: { id: id2 } })).maxCandidates).toBe(planCap);

    // Sửa vượt trần ⇒ trả capClampedTo; sửa trường khác không đụng số đã chụp.
    const r = await updateExamSession(teacher, id, { maxCandidates: planCap + 10 });
    expect(r).toEqual({ capClampedTo: planCap });
    await prisma.examSession.update({ where: { id }, data: { maxCandidates: planCap + 500 } });
    await updateExamSession(teacher, id, { title: "đổi tên", maxCandidates: planCap + 500 });
    const after = await prisma.examSession.findUniqueOrThrow({ where: { id } });
    expect(after.maxCandidates).toBe(planCap + 500);
  });

  it("ca do giảng viên Pro tạo, người sửa Free ⇒ kẹp theo gói của người tạo", async () => {
    const { teacher, examId } = await setup();
    const pro = await prisma.plan.findUniqueOrThrow({ where: { key: "pro" } });
    await prisma.subscription.create({
      data: {
        planId: pro.id,
        userId: teacher,
        source: "admin",
        startsAt: new Date(Date.now() - 3600_000),
        endsAt: new Date("2099-01-01T00:00:00.000Z"),
      },
    });
    const { id } = await createFormalSession(teacher, { examId, accessMode: "open_code", maxCandidates: 300 });
    const free = await makeTeacher("capfree");
    await prisma.examSession.update({ where: { id }, data: { createdById: teacher } });
    // Người sửa Free là đồng giảng viên của khoá.
    const ex = await prisma.exam.findUniqueOrThrow({ where: { id: examId }, select: { courseId: true } });
    await prisma.courseInstructor.create({ data: { courseId: ex.courseId!, userId: free, role: "co-instructor" } });
    const r = await updateExamSession(free, id, { maxCandidates: 250 });
    expect(r).toEqual({});
    expect((await prisma.examSession.findUniqueOrThrow({ where: { id } })).maxCandidates).toBe(250);
  });

  it("sửa tên ca không giới hạn (null) ⇒ vẫn null, không báo kẹp", async () => {
    const { teacher, examId } = await setup();
    delete process.env.PLANS_ENABLED;
    const { id } = await createFormalSession(teacher, { examId, accessMode: "open_code" });
    process.env.PLANS_ENABLED = "1";
    const r = await updateExamSession(teacher, id, { title: "đổi tên", maxCandidates: null });
    expect(r).toEqual({});
    expect((await prisma.examSession.findUniqueOrThrow({ where: { id } })).maxCandidates).toBeNull();
  });

  it("tắt tầng gói ⇒ giữ nguyên số nhập", async () => {
    const { teacher, examId } = await setup();
    delete process.env.PLANS_ENABLED;
    const { id } = await createFormalSession(teacher, { examId, accessMode: "open_code", maxCandidates: 200 });
    const row = await prisma.examSession.findUniqueOrThrow({ where: { id } });
    expect(row.maxCandidates).toBe(200);
    expect(row.createdById).toBe(teacher);
    const { id: id2 } = await createFormalSession(teacher, { examId, accessMode: "open_code" });
    expect((await prisma.examSession.findUniqueOrThrow({ where: { id: id2 } })).maxCandidates).toBeNull();
  });
});
