import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { registerUser } from "../../auth/register";
import { deleteUser } from "../../auth/deleteUser";
import { enrollInCourse } from "../../learning/enroll";
import { isLearnerActivityType } from "../../learning/activity";
import { applyAutoGradingForAttempt, createExam, createExamQuestion, createSection, endCurrentSection, getExamAttemptReview, listMockExamsForLearner, publishExam, saveAnswer, startExamAttempt, startPracticeSession } from "../../exam";
import { createCourse } from "../courses";
import { createModule } from "../modules";
import { createLesson } from "../lessons";
import { getLearnerPlacement, getPlacementSettings, grantPlacementRetake, placementLevelFor, placementResultsFor, placementScoreProblem, removePlacement, savePlacement } from ".";

const BASE = "http://localhost:3000";
const MCQ = { type: "mcq" as const, prompt: "Q", points: 1, config: { options: [{ id: "a", label: "A", isCorrect: true }, { id: "b", label: "B", isCorrect: false }] } };
let n = 0;
const user = async (tag: string) => (await registerUser({ email: `pl-${tag}-${++n}-${Date.now()}@e.com`, password: "password1234", displayName: tag }, BASE)).userId;

async function setup(opts: { essay?: boolean } = {}) {
  const owner = await user("owner");
  const { courseId } = await createCourse(owner, { title: "Nghe", description: "x", slug: `pl-${++n}-${Date.now()}` });
  await prisma.course.update({ where: { id: courseId }, data: { status: "published", publishedAt: new Date() } });
  const low = (await createModule(owner, courseId, { title: "A1", orderIndex: 0 })).moduleId;
  const high = (await createModule(owner, courseId, { title: "A2", orderIndex: 1 })).moduleId;
  const l1 = (await createLesson(owner, low, { title: "Bài 1", orderIndex: 0 })).lessonId;
  const l2 = (await createLesson(owner, high, { title: "Bài 2", orderIndex: 0 })).lessonId;
  const { examId } = await createExam(owner, courseId, { title: "Đầu vào", durationMin: 10, mockMode: true });
  const { id: sectionId } = await createSection(owner, examId, { title: "Nghe", durationMin: 10, languageSkill: "listening" });
  for (let i = 0; i < 4; i++) await createExamQuestion(owner, examId, { ...MCQ, sectionId });
  if (opts.essay) await createExamQuestion(owner, examId, { type: "essay", prompt: "Viết", points: 1, config: {}, sectionId });
  const questionIds = (await prisma.examQuestion.findMany({ where: { examId, type: "mcq" }, select: { id: true } })).map((x) => x.id);
  await publishExam(owner, examId);
  const learner = await user("learner");
  await enrollInCourse(learner, courseId);
  const config = { examId, minScores: { "A1-A2": 0, "A2-B1": 2, "B2-C1": 4 }, moduleLevels: { [low]: "A1-A2", [high]: "A2-B1" } };
  const take = async (right: number, retake = false) => {
    const a = await startExamAttempt(learner, examId, undefined, { retake });
    const subject = { kind: "user" as const, userId: learner };
    for (const [i, id] of questionIds.entries()) await saveAnswer(subject, a.attemptId, id, { answerJson: { optionIds: [i < right ? "a" : "b"] }, sessionToken: a.sessionToken });
    await endCurrentSection(subject, a.attemptId);
    await applyAutoGradingForAttempt(a.attemptId); // thật: worker chấm sau khi nộp
    return a.attemptId;
  };
  return { owner, courseId, low, high, l1, l2, examId, learner, config, take };
}

describe("mức theo điểm", () => {
  const min = { "A1-A2": 0, "A2-B1": 15, "B2-C1": 30 };
  it("đúng bằng mức tối thiểu thì thuộc mức đó, mức bỏ trống thì không xếp tới", () => {
    expect([0, 14.9, 15, 29, 30, 40].map((s) => placementLevelFor(s, min))).toEqual(["A1-A2", "A1-A2", "A2-B1", "A2-B1", "B2-C1", "B2-C1"]);
  });
  it("bắt mức điểm sai", () => {
    expect(placementScoreProblem(min, 40)).toBeNull();
    expect(placementScoreProblem({ "A1-A2": 1 }, 40)).toBe("first_not_zero");
    expect(placementScoreProblem({ "A1-A2": 0, "A2-B1": 20, "B1-B2": 20 }, 40)).toBe("not_increasing");
    expect(placementScoreProblem(min, 29)).toBe("above_total");
  });
});

describe("kiểm tra đầu vào", () => {
  let s: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { s = await setup(); });

  it("từ mời làm đến kết quả, và chỉ một lượt cho tới khi được mở lại", async () => {
    expect(await getLearnerPlacement(s.learner, s.courseId)).toBeNull();
    expect(await listMockExamsForLearner(s.learner, s.courseId)).toHaveLength(1);
    await savePlacement(s.owner, s.courseId, s.config);
    expect(await listMockExamsForLearner(s.learner, s.courseId)).toHaveLength(0);
    await expect(startPracticeSession(s.learner, s.examId, {} as never)).rejects.toMatchObject({ code: "practice_disabled" });
    expect(await getLearnerPlacement(s.learner, s.courseId)).toMatchObject({ state: "todo", questions: 4, minutes: 10, level: null, lessons: [], retakeOpen: false });

    const first = await s.take(1);
    // Đáp án không lộ qua trang xem lại: đề dùng lại cho người mới và cho lượt làm lại.
    await expect(getExamAttemptReview({ kind: "user", userId: s.learner }, first)).rejects.toMatchObject({ details: "results_hidden" });
    expect(await getLearnerPlacement(s.learner, s.courseId)).toMatchObject({ state: "done", score: 1, totalPoints: 4, level: "A1-A2", lessons: [{ id: s.l1 }] });
    await expect(startExamAttempt(s.learner, s.examId, undefined, { retake: true })).rejects.toMatchObject({ code: "attempt_already_submitted" });

    await grantPlacementRetake(s.owner, s.courseId, s.learner);
    await grantPlacementRetake(s.owner, s.courseId, s.learner);
    expect(await prisma.learningEvent.count({ where: { eventType: "course.placement.retake_granted", courseId: s.courseId } })).toBe(1);
    expect((await getLearnerPlacement(s.learner, s.courseId))!.retakeOpen).toBe(true);
    await s.take(2, true);
    expect(await getLearnerPlacement(s.learner, s.courseId)).toMatchObject({ score: 2, level: "A2-B1", lessons: [{ id: s.l2 }], retakeOpen: false });
    await expect(startExamAttempt(s.learner, s.examId, undefined, { retake: true })).rejects.toMatchObject({ code: "attempt_already_submitted" });
  });

  it("mức chưa có bài, bài ẩn hoặc khoá: không gợi ý bài nào", async () => {
    await savePlacement(s.owner, s.courseId, s.config);
    await s.take(4);
    expect(await getLearnerPlacement(s.learner, s.courseId)).toMatchObject({ level: "B2-C1", lessons: [] });
    await savePlacement(s.owner, s.courseId, { ...s.config, minScores: { "A1-A2": 0 } });
    expect((await getLearnerPlacement(s.learner, s.courseId))!.lessons).toHaveLength(1);
    await prisma.lesson.update({ where: { id: s.l1 }, data: { isHidden: true } });
    expect((await getLearnerPlacement(s.learner, s.courseId))!.lessons).toHaveLength(0);
  });

  it("đề còn câu chờ chấm: chờ, không đoán trình độ", async () => {
    const e = await setup({ essay: true });
    await savePlacement(e.owner, e.courseId, e.config);
    await e.take(4);
    expect(await getLearnerPlacement(e.learner, e.courseId)).toMatchObject({ state: "waiting", score: null, level: null, lessons: [] });
  });

  it("chỉ người sửa khoá đặt được, và từ chối thiết lập sai", async () => {
    await expect(savePlacement(s.learner, s.courseId, s.config)).rejects.toMatchObject({ code: "forbidden" });
    await expect(getPlacementSettings(s.learner, s.courseId)).rejects.toMatchObject({ code: "forbidden" });
    await expect(savePlacement(s.owner, s.courseId, { ...s.config, minScores: { "A1-A2": 0, "A2-B1": 5 } })).rejects.toMatchObject({ code: "above_total" });
    const other = await setup();
    await expect(savePlacement(s.owner, s.courseId, { ...s.config, examId: other.examId })).rejects.toMatchObject({ code: "exam_not_usable" });
    await prisma.exam.update({ where: { id: s.examId }, data: { status: "draft" } });
    await expect(savePlacement(s.owner, s.courseId, s.config)).rejects.toMatchObject({ code: "exam_not_usable" });
    await expect(grantPlacementRetake(s.learner, s.courseId, s.learner)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("gỡ thì hết thẻ; xoá tài khoản thì mất dấu cho làm lại; sự kiện không phải hoạt động học", async () => {
    await savePlacement(s.owner, s.courseId, s.config);
    await expect(grantPlacementRetake(s.owner, s.courseId, s.learner)).rejects.toMatchObject({ code: "nothing_to_retake" });
    await s.take(1);
    await grantPlacementRetake(s.owner, s.courseId, s.learner);
    const admin = await user("admin");
    const role = await prisma.role.findUniqueOrThrow({ where: { name: "admin" } });
    await prisma.userRole.create({ data: { userId: admin, roleId: role.id } });
    await deleteUser(admin, s.learner);
    expect(await prisma.coursePlacementRetake.count({ where: { userId: s.learner } })).toBe(0);
    await removePlacement(s.owner, s.courseId);
    expect(await placementResultsFor(s.courseId, [s.learner])).toBeNull();
    expect(isLearnerActivityType("course.placement.configured")).toBe(false);
  });
});
