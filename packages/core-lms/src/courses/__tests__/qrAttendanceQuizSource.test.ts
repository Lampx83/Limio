/**
 * CENTER.C2-QR — lấy câu điểm danh từ quiz trong bài học (N1–N3, N6 trong docs/superpowers/specs/2026-12-03-diem-danh-qr-design.md).
 */
import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { startAttempt } from "../../quizzes/attempts";
import { createCuepointQuiz } from "../../quizzes/cuepoint";
import { createQuestion } from "../../quizzes/questions";
import { createQuiz } from "../../quizzes/quizzes";
import { createCourse } from "../courses";
import { createLesson } from "../lessons";
import { createModule } from "../modules";
import { countCorrect, toStudentQuestion } from "../qrAttendance/questions";
import { quizQuestionToQr, type QuizSourceQuestion } from "../qrAttendance/quizSource";
import { listQrQuizQuestions, openQrSession, prepareQrSession } from "../qrAttendance/sessions";
import { createCourseSection } from "../sections";
import { T0, setupQr, type QrFixture } from "./qrFixture";

const opt = (id: string, label: string, isCorrect: boolean, extra: Record<string, unknown> | null = null, orderIndex = 0) => ({ id, label, isCorrect, extra, orderIndex });
const src = (type: QuizSourceQuestion["type"], options: QuizSourceQuestion["options"], extra: Record<string, unknown> | null = null): QuizSourceQuestion => ({
  id: "q1",
  type,
  prompt: "Đề",
  points: 1,
  extra,
  options,
});
const grade = (q: QuizSourceQuestion, answer: unknown) => {
  const out = quizQuestionToQr(q)!;
  return countCorrect([out], [out.id], { [out.id]: answer });
};

describe("đổi câu quiz sang câu điểm danh", () => {
  const abc = [opt("a", "A", true), opt("b", "B", false, null, 1), opt("c", "C", false, null, 2)];

  it("N3: trắc nghiệm một đáp án đúng giữ một lựa chọn; nhiều đáp án đúng thành nhiều lựa chọn", () => {
    expect(quizQuestionToQr(src("mcq", abc))!.type).toBe("mcq");
    expect(grade(src("mcq", abc), { optionIds: ["a"] })).toBe(1);
    const two = src("mcq", [opt("a", "A", true), opt("b", "B", true, null, 1), opt("c", "C", false, null, 2)]);
    expect(quizQuestionToQr(two)!.type).toBe("multi");
    expect(grade(two, { optionIds: ["b", "a"] })).toBe(1);
    expect(grade(two, { optionIds: ["a"] })).toBe(0);
    expect(quizQuestionToQr(src("multi", abc))!.type).toBe("multi");
  });

  it("N3: đúng/sai và điền từ", () => {
    const tf = src("true_false", [opt("d", "Đúng", false), opt("s", "Sai", true, null, 1)]);
    expect(quizQuestionToQr(tf)!.type).toBe("mcq");
    expect(grade(tf, { optionIds: ["s"] })).toBe(1);
    const fill = src("fill_in", [opt("x", "Hà Nội", true), opt("y", "Hanoi", true, null, 1)]);
    const out = quizQuestionToQr(fill)!;
    expect(out.type).toBe("gap_fill");
    const blank = (out.config as { blanks: Array<{ id: string }> }).blanks[0]!.id;
    expect(grade(fill, { blanks: { [blank]: "  hà   nội " } })).toBe(1);
    expect(grade(fill, { blanks: { [blank]: "Huế" } })).toBe(0);
  });

  it("N3: sắp xếp theo orderIndex, ghép cặp, điền số, kéo thả", () => {
    const order = src("ordering", [opt("2", "hai", false, null, 1), opt("1", "một", false, null, 0)]);
    expect(grade(order, { order: ["1", "2"] })).toBe(1);
    expect(grade(order, { order: ["2", "1"] })).toBe(0);

    const pair = (id: string, side: string, key: string) => opt(id, id, false, { side, pairKey: key });
    const match = src("matching", [pair("l1", "left", "x"), pair("r2", "right", "y"), pair("l2", "left", "y"), pair("r1", "right", "x")]);
    expect(grade(match, { matched: { l1: "l1", l2: "l2" } })).toBe(1);
    expect(grade(match, { matched: { l1: "l2", l2: "l1" } })).toBe(0);
    expect((quizQuestionToQr(match)!.config as { pairs: unknown[] }).pairs[0]).toEqual({ id: "l1", left: "l1", right: "r1" });

    const num = src("numerical", [], { expected: 3.14, tolerance: 0.01 });
    expect(grade(num, { value: "3.145" })).toBe(1);
    expect(grade(num, { value: "4" })).toBe(0);

    const drag = src("drag_drop_fill", [opt("t1", "x", true, { blankIndex: 1 }), opt("t2", "y", false)]);
    expect(grade(drag, { placed: { "1": "t1" } })).toBe(1);
    expect(grade(drag, { placed: { "1": "t2" } })).toBe(0);
  });

  it("N3: bản gửi cho sinh viên không có đáp án và lời giải", () => {
    const out = quizQuestionToQr(src("mcq", abc))!;
    expect(JSON.stringify(toStudentQuestion(out, "att"))).not.toMatch(/isCorrect|explanation/);
  });

  it("N2: dạng không chấm tự động được trên điện thoại thì bỏ qua", () => {
    expect(quizQuestionToQr(src("essay", []))).toBeNull();
    expect(quizQuestionToQr(src("short_answer", [opt("a", "A", true)]))).toBeNull();
    expect(quizQuestionToQr(src("mcq", abc, { audioUrl: "/api/lesson-media/audio/a.mp3" }))).toBeNull();
    expect(quizQuestionToQr(src("ordering", [opt("1", "a", false), opt("2", "b", false, null, 1)], { altSequences: [["b", "a"]] }))).toBeNull();
    expect(quizQuestionToQr(src("mcq", [opt("a", "A", true)]))).toBeNull(); // chỉ một phương án
    expect(quizQuestionToQr(src("numerical", []))).toBeNull(); // thiếu đáp số
  });
});

const MCQ = { type: "mcq" as const, prompt: "Thủ đô?", options: [{ label: "Hà Nội", isCorrect: true }, { label: "Huế", isCorrect: false }] };

async function lessonIn(owner: string, courseId: string, title: string, orderIndex = 0) {
  const { moduleId } = await createModule(owner, courseId, { title: `Chương ${title}`, orderIndex });
  return (await createLesson(owner, moduleId, { title, orderIndex: 0 })).lessonId;
}

async function quizIn(f: QrFixture, lessonId: string | undefined, title: string, hidden = false) {
  const { quizId } = await createQuiz(f.owner, { courseId: f.courseId, ...(lessonId ? { lessonId } : {}) }, { title });
  if (hidden) await prisma.quiz.update({ where: { id: quizId }, data: { isHidden: true } });
  const { questionId } = await createQuestion(f.owner, quizId, MCQ);
  return { quizId, questionId };
}

const openWith = (actor: string, sectionId: string, quizQuestionIds: string[]) => openQrSession(actor, { sectionId, quizQuestionIds }, prisma, T0);

describe("quiz trong bài học làm nguồn câu hỏi", () => {
  it("N1: liệt kê quiz gắn bài theo thứ tự bài; bỏ quiz không gắn bài, quiz trong video, quiz khoá khác", async () => {
    const f = await setupQr("n1");
    const l1 = await lessonIn(f.owner, f.courseId, "Bài 1");
    const l2 = await lessonIn(f.owner, f.courseId, "Bài 2", 1);
    const b = await quizIn(f, l2, "Điểm danh 2", true);
    const a = await quizIn(f, l1, "Điểm danh 1");
    await createQuestion(f.owner, a.quizId, { type: "essay", prompt: "Luận" });
    await prisma.quiz.update({ where: { id: a.quizId }, data: { timeLimitSec: 600 } });
    await quizIn(f, undefined, "Quiz rời");
    await createCuepointQuiz(f.owner, l1, { atSec: 5, question: { ...MCQ, skillIds: [] } });

    const prep = await prepareQrSession(f.owner, f.sectionId, prisma, T0);
    expect(prep.quizzes).toEqual([
      { id: a.quizId, title: "Điểm danh 1", lessonTitle: "Bài 1", hidden: false, questionCount: 1, secPerQuestion: 300 },
      { id: b.quizId, title: "Điểm danh 2", lessonTitle: "Bài 2", hidden: true, questionCount: 1, secPerQuestion: null },
    ]);
    expect(await listQrQuizQuestions(f.owner, f.sectionId, a.quizId, prisma)).toEqual({
      questions: [{ id: a.questionId, type: "mcq", prompt: "Thủ đô?" }],
      skipped: 1,
    });
  });

  it("mở phiên chụp câu quiz theo đúng thứ tự chọn", async () => {
    const f = await setupQr("n-open");
    const l = await lessonIn(f.owner, f.courseId, "Bài 1");
    const a = await quizIn(f, l, "Q1");
    const second = (await createQuestion(f.owner, a.quizId, { ...MCQ, prompt: "Câu hai" })).questionId;
    const { sessionId } = await openWith(f.owner, f.sectionId, [second, a.questionId]);
    const s = await prisma.qrAttendanceSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect((s.questions as Array<{ id: string; type: string }>).map((q) => [q.id, q.type])).toEqual([
      [second, "mcq"],
      [a.questionId, "mcq"],
    ]);
  });

  it("N1: câu của khoá khác không dùng được; người ngoài khoá không xem được", async () => {
    const f = await setupQr("n-authz");
    const l = await lessonIn(f.owner, f.courseId, "Bài 1");
    const mine = await quizIn(f, l, "Q1");

    const { courseId: other } = await createCourse(f.owner, { title: "k2", description: "d", slug: "qr-n-authz-2" });
    const { id: otherSection } = await createCourseSection(f.owner, other, { name: "L" });
    await expect(openWith(f.owner, otherSection, [mine.questionId])).rejects.toMatchObject({ code: "quiz_not_found" });
    await expect(listQrQuizQuestions(f.owner, otherSection, mine.quizId, prisma)).rejects.toMatchObject({ code: "quiz_not_found" });
    await expect(listQrQuizQuestions(f.outsider, f.sectionId, mine.quizId, prisma)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("N2: chọn câu không dùng được thì không mở phiên", async () => {
    const f = await setupQr("n-bad");
    const l = await lessonIn(f.owner, f.courseId, "Bài 1");
    const a = await quizIn(f, l, "Q1");
    const essay = (await createQuestion(f.owner, a.quizId, { type: "essay", prompt: "Luận" })).questionId;
    await expect(openWith(f.owner, f.sectionId, [essay])).rejects.toMatchObject({ code: "validation_failed" });
    expect(await prisma.qrAttendanceSession.count({ where: { meeting: { sectionId: f.sectionId } } })).toBe(0);
  });
});

describe("quiz đã ẩn", () => {
  it("N6: học viên không mở được lượt mới bằng link; người sửa khoá xem thử được; lượt đang dở vẫn tiếp tục", async () => {
    const f = await setupQr("n6");
    const l = await lessonIn(f.owner, f.courseId, "Bài 1");
    const a = await quizIn(f, l, "Q1");
    const early = await startAttempt(f.an, a.quizId);
    await prisma.quiz.update({ where: { id: a.quizId }, data: { isHidden: true } });

    await expect(startAttempt(f.binh, a.quizId)).rejects.toMatchObject({ code: "quiz_not_open" });
    expect(await startAttempt(f.an, a.quizId)).toEqual({ attemptId: early.attemptId, created: false });
    expect((await startAttempt(f.owner, a.quizId)).created).toBe(true);
  });

  it("N6: quiz trong video (ẩn sẵn) vẫn mở được", async () => {
    const f = await setupQr("n6-cue");
    const l = await lessonIn(f.owner, f.courseId, "Bài 1");
    const { quizId } = await createCuepointQuiz(f.owner, l, { atSec: 5, question: { ...MCQ, skillIds: [] } });
    expect((await startAttempt(f.an, quizId)).created).toBe(true);
  });
});
