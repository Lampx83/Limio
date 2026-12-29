import { describe, expect, it } from "vitest";
import { prisma } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import {
  createCourse,
  createExam,
  createOralMaterialTopicList,
  enrollInCourse,
  publishExam,
  openOralExamSession,
  registerUser,
  startOralExamAttempt,
} from "@feedbackme/core-lms";
import {
  DEFAULT_MONTHLY_TOKENS_LEARNER,
  chargeTokens,
} from "../aiTutor/tokenWallet";
import { DEFAULT_MODEL, assertWithinCaps } from "../aiTutor/aiTutor";
import { AiTutorError } from "../aiTutor/errors";
import { embedMaterial } from "../oralExam/materialEmbeddings";
import { ORAL_EXAMINER_PROMPT_VERSION, runOralExamTurn } from "../oralExam/examinerChat";
import type { ChatComputeFn } from "../oralExam/chat";
import type { EmbedComputeFn } from "../oralExam/embeddings";

const BASE = "http://localhost:3000";
const DIM = 1536;

function fakeVector(x: number): number[] {
  const v = new Array(DIM).fill(0);
  v[0] = x;
  return v;
}

function fakeEmbed(vector = fakeVector(1)): EmbedComputeFn {
  return async (texts) => ({ embeddings: texts.map(() => vector), tokensUsed: 5 });
}

function scriptedChat(replies: string[]): { compute: ChatComputeFn; calls: number } {
  const state = { calls: 0 };
  const compute: ChatComputeFn = async () => {
    const content = replies[state.calls] ?? replies[replies.length - 1]!;
    state.calls++;
    return { content, inputTokens: 10, outputTokens: 20 };
  };
  return { compute, calls: state.calls };
}

async function setup(slug: string, durationMin = 60) {
  const owner = await registerUser(
    { email: `ot-o-${slug}@e.com`, password: "password1234", displayName: "O" },
    BASE,
  );
  const course = await createCourse(owner.userId, {
    title: `Course ${slug}`,
    description: "x",
    slug: `ot-course-${slug}`,
  });
  await prisma.course.update({
    where: { id: course.courseId },
    data: { status: "published", publishedAt: new Date() },
  });
  const now = Date.now();
  const { examId } = await createExam(owner.userId, course.courseId, {
    title: "Vấn đáp",
    durationMin,
    openAt: new Date(now - 60_000),
    closeAt: new Date(now + 7 * 24 * 60 * 60_000),
    kind: "oral",
  });
  const { materialId } = await createOralMaterialTopicList(owner.userId, examId, {
    title: "Chủ đề",
    text: "Vòng lặp for và while.",
  });
  await embedMaterial(owner.userId, materialId, fakeEmbed());
  await publishExam(owner.userId, examId);
  await openOralExamSession(owner.userId, examId);

  const learner = await registerUser(
    { email: `ot-l-${slug}@e.com`, password: "password1234", displayName: "L" },
    BASE,
  );
  await enrollInCourse(learner.userId, course.courseId);
  const { attemptId } = await startOralExamAttempt(learner.userId, examId);
  return { ownerId: owner.userId, examId, learnerId: learner.userId, attemptId, materialId };
}

describe("số đo của lượt vấn đáp (docs/du-lieu-nghien-cuu.md)", () => {
  const served = (content: string): ChatComputeFn => async () => ({ content, inputTokens: 1, outputTokens: 2, model: "qwen-that" });

  it("ghi cách trả lời ở lượt sinh viên; mô hình, độ trễ, phiên bản lời đề ở lượt giám khảo", async () => {
    const s = await setup("m1");
    const base = { attemptId: s.attemptId, studentUserId: s.learnerId, computeEmbed: fakeEmbed(), computeChat: served("Câu hỏi?") };
    await runOralExamTurn({ ...base, studentMessage: null, measure: { inputMode: "typed" } });
    await runOralExamTurn({ ...base, studentMessage: "Em nói ạ", measure: { inputMode: "spoken" } });
    const [q1, a, q2] = await prisma.oralExamTurn.findMany({ where: { attemptId: s.attemptId }, orderBy: { createdAt: "asc" } });
    expect(q1).toMatchObject({ role: "examiner", inputMode: null, modelRequested: DEFAULT_MODEL, modelServed: "qwen-that", fallback: false, promptVersion: ORAL_EXAMINER_PROMPT_VERSION });
    expect(a).toMatchObject({ role: "student", inputMode: "spoken", modelRequested: null, latencyMs: null });
    expect(q2!.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("câu kết soạn sẵn thay lời AI thì fallback = true", async () => {
    const s = await setup("m2");
    const base = { attemptId: s.attemptId, studentUserId: s.learnerId, computeEmbed: fakeEmbed(), computeChat: served("Em hãy nêu thêm ví dụ?"), measure: { inputMode: "typed" as const } };
    await runOralExamTurn({ ...base, studentMessage: null });
    await runOralExamTurn({ ...base, studentMessage: "xong", forceEnd: true });
    const last = await prisma.oralExamTurn.findFirst({ where: { attemptId: s.attemptId }, orderBy: { createdAt: "desc" } });
    expect(last).toMatchObject({ role: "examiner", fallback: true });
  });

  it("không bật đo thì mọi cột đo để trống", async () => {
    const s = await setup("m3");
    await runOralExamTurn({ attemptId: s.attemptId, studentUserId: s.learnerId, studentMessage: null, computeChat: served("Câu hỏi?"), computeEmbed: fakeEmbed() });
    const t = await prisma.oralExamTurn.findFirst({ where: { attemptId: s.attemptId } });
    expect(t).toMatchObject({ inputMode: null, modelRequested: null, modelServed: null, fallback: null, latencyMs: null, promptVersion: null });
  });
});

describe("runOralExamTurn (A6.3)", () => {
  it("asks an opening question on the first call", async () => {
    const s = await setup("t1");
    const { compute } = scriptedChat(["Vòng lặp for hoạt động thế nào?"]);
    const r = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r).toEqual({
      assistantContent: "Vòng lặp for hoạt động thế nào?",
      ended: false,
      questionsAsked: 1,
    });

    const turns = await prisma.oralExamTurn.findMany({ where: { attemptId: s.attemptId } });
    expect(turns).toHaveLength(1);
    expect(turns[0]!.role).toBe("examiner");

    // Token của lượt trừ vào ví người tạo đề, không vào ví học viên (goi-tai-khoan.md §5.3).
    const usage = await prisma.aiUsageLog.findFirst({
      where: { userId: s.ownerId, model: DEFAULT_MODEL },
    });
    expect(usage?.tokensInput).toBe(10);
    expect(usage?.tokensOutput).toBe(20);
    expect(await prisma.aiUsageLog.count({ where: { userId: s.learnerId } })).toBe(0);

    const ev = await prisma.learningEvent.findFirst({
      where: { eventType: LearningEventType.ExamOralAttemptTurnRecorded, userId: s.learnerId },
    });
    expect((ev!.payload as Record<string, unknown>).questionsAsked).toBe(1);
    expect((ev!.payload as Record<string, unknown>).ended).toBe(false);
  });

  it("uses the exam's configured language directive on the opening question, not inference", async () => {
    const s = await setup("t1c");
    await prisma.exam.update({ where: { id: s.examId }, data: { language: "en" } });
    let seenPrompt = "";
    const capture: ChatComputeFn = async (messages) => {
      seenPrompt = messages[0]!.content;
      return { content: "How does a for loop work?", inputTokens: 1, outputTokens: 1 };
    };
    await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: capture,
      computeEmbed: fakeEmbed(),
    });
    expect(seenPrompt).toContain("Ask and respond ENTIRELY in English");
    expect(seenPrompt).not.toContain("tiếng Việt");
  });

  it("chỉ nhắc chào hỏi + giới thiệu bản thân ở lượt đầu tiên, không lặp lại ở lượt sau", async () => {
    const s = await setup("t1cc");
    const prompts: string[] = [];
    const capture: ChatComputeFn = async (messages) => {
      prompts.push(messages[0]!.content);
      return {
        content: prompts.length === 1 ? "Xin chào! Vòng lặp for hoạt động thế nào?" : "Còn while thì sao?",
        inputTokens: 1,
        outputTokens: 1,
      };
    };
    await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: capture,
      computeEmbed: fakeEmbed(),
    });
    await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: "For lặp qua từng phần tử.",
      computeChat: capture,
      computeEmbed: fakeEmbed(),
    });
    expect(prompts[0]).toContain("chào hỏi và giới thiệu ngắn gọn bản thân");
    expect(prompts[1]).not.toContain("chào hỏi và giới thiệu ngắn gọn bản thân");
  });

  it("chèn examinerInstructions của GV vào system prompt, không thay thế nguyên tắc cứng", async () => {
    const s = await setup("t1d");
    await prisma.exam.update({
      where: { id: s.examId },
      data: { examinerInstructions: "Không để sinh viên dẫn dắt cuộc hội thoại." },
    });
    let seenPrompt = "";
    const capture: ChatComputeFn = async (messages) => {
      seenPrompt = messages[0]!.content;
      return { content: "Vòng lặp for hoạt động thế nào?", inputTokens: 1, outputTokens: 1 };
    };
    await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: capture,
      computeEmbed: fakeEmbed(),
    });
    expect(seenPrompt).toContain("Không để sinh viên dẫn dắt cuộc hội thoại.");
    expect(seenPrompt).toContain("Nguyên tắc:"); // 4 nguyên tắc cứng vẫn còn nguyên
  });

  it("rejects a non-null studentMessage on the very first call", async () => {
    const s = await setup("t2");
    await expect(
      runOralExamTurn({
        attemptId: s.attemptId,
        studentUserId: s.learnerId,
        studentMessage: "câu trả lời sớm",
        computeChat: scriptedChat(["x"]).compute,
        computeEmbed: fakeEmbed(),
      }),
    ).rejects.toMatchObject({ code: "validation_failed", details: "first_turn_must_be_empty" });
  });

  it("records the student answer, then asks a follow-up grounded in a search result", async () => {
    const s = await setup("t3");
    const { compute } = scriptedChat(["Câu hỏi 1?", "Câu hỏi 2 dựa trên trả lời trước?"]);

    await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    const r2 = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: "For lặp qua từng phần tử.",
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r2.questionsAsked).toBe(2);
    expect(r2.ended).toBe(false);

    const turns = await prisma.oralExamTurn.findMany({
      where: { attemptId: s.attemptId },
      orderBy: { createdAt: "asc" },
    });
    expect(turns.map((t) => t.role)).toEqual(["examiner", "student", "examiner"]);
    expect(turns[1]!.content).toBe("For lặp qua từng phần tử.");
  });

  it("rejects wrong_turn_order when the last stored turn is not from the examiner", async () => {
    const s = await setup("t4");
    // Trạng thái hỏng có chủ đích: 2 lượt student liên tiếp, không do luồng
    // bình thường tạo ra — kiểm tra hàm tự vệ đúng khi dữ liệu bất thường.
    await prisma.oralExamTurn.create({
      data: { attemptId: s.attemptId, role: "student", content: "lỡ tay" },
    });
    await expect(
      runOralExamTurn({
        attemptId: s.attemptId,
        studentUserId: s.learnerId,
        studentMessage: "câu tiếp",
        computeChat: scriptedChat(["x"]).compute,
        computeEmbed: fakeEmbed(),
      }),
    ).rejects.toMatchObject({ code: "validation_failed", details: "wrong_turn_order" });
  });

  it("không có trần số câu hỏi: hỏi tiếp dù đã qua 8 câu cũ, chỉ kết thúc khi hết giờ/forceEnd", async () => {
    const s = await setup("t5");
    // Trước đây trần cứng 8 câu sẽ đóng buổi ở đây. Seed 12 câu hỏi đã trả lời, còn thời gian.
    const QUESTIONS = 12;
    for (let i = 0; i < QUESTIONS; i++) {
      await prisma.oralExamTurn.create({
        data: { attemptId: s.attemptId, role: "examiner", content: `Q${i}` },
      });
      if (i < QUESTIONS - 1) {
        await prisma.oralExamTurn.create({
          data: { attemptId: s.attemptId, role: "student", content: `A${i}` },
        });
      }
    }
    const { compute } = scriptedChat(["Câu hỏi tiếp theo?"]);
    const r = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: `A${QUESTIONS - 1}`,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r.ended).toBe(false);
    expect(r.questionsAsked).toBe(QUESTIONS + 1);

    const attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: s.attemptId } });
    expect(attempt.status).toBe("in_progress");
  });

  it("ends the exam once time is up, even on the opening turn", async () => {
    const s = await setup("t6", 1); // 1 phút — sẽ ép hết giờ ngay bên dưới
    await prisma.examAttempt.update({
      where: { id: s.attemptId },
      data: { startedAt: new Date(Date.now() - 10 * 60_000) },
    });
    const { compute } = scriptedChat(["Hết giờ, xin cảm ơn."]);
    const r = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r.ended).toBe(true);
    expect(r.questionsAsked).toBe(0);
    const attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: s.attemptId } });
    expect(attempt.status).toBe("submitted");
  });

  it("rejects once the attempt is no longer in_progress", async () => {
    const s = await setup("t7");
    await prisma.examAttempt.update({
      where: { id: s.attemptId },
      data: { status: "submitted", submittedAt: new Date() },
    });
    await expect(
      runOralExamTurn({
        attemptId: s.attemptId,
        studentUserId: s.learnerId,
        studentMessage: null,
        computeChat: scriptedChat(["x"]).compute,
        computeEmbed: fakeEmbed(),
      }),
    ).rejects.toMatchObject({ code: "validation_failed", details: "attempt_ended" });
  });

  it("rejects a different user answering someone else's attempt", async () => {
    const s = await setup("t8");
    const other = await registerUser(
      { email: "ot-other-t8@e.com", password: "password1234", displayName: "X" },
      BASE,
    );
    await expect(
      runOralExamTurn({
        attemptId: s.attemptId,
        studentUserId: other.userId,
        studentMessage: null,
        computeChat: scriptedChat(["x"]).compute,
        computeEmbed: fakeEmbed(),
      }),
    ).rejects.toMatchObject({ code: "validation_failed", details: "wrong_user" });
  });

  it("rejects an ExamAttempt that belongs to a written exam", async () => {
    const owner = await registerUser(
      { email: "ot-owner-t9@e.com", password: "password1234", displayName: "O" },
      BASE,
    );
    const course = await createCourse(owner.userId, {
      title: "Written course t9",
      description: "x",
      slug: "ot-written-t9",
    });
    const { examId } = await createExam(owner.userId, course.courseId, {
      title: "Written",
      durationMin: 20,
    });
    // Tạo ExamAttempt tay cho đề thi VIẾT — mô phỏng dữ liệu sai loại, kiểm
    // tra guard defensive chứ luồng bình thường không tạo ra được trạng thái này.
    const attempt = await prisma.examAttempt.create({
      data: {
        examId,
        userId: owner.userId,
        durationSec: 1200,
        sessionToken: "tok-t9",
      },
    });
    await expect(
      runOralExamTurn({
        attemptId: attempt.id,
        studentUserId: owner.userId,
        studentMessage: null,
        computeChat: scriptedChat(["x"]).compute,
        computeEmbed: fakeEmbed(),
      }),
    ).rejects.toMatchObject({ code: "validation_failed", details: "not_oral_exam" });
  });

  it("forceEnd closes the attempt immediately without a student answer", async () => {
    const s = await setup("t11");
    const { compute } = scriptedChat(["Câu hỏi 1?", "Cảm ơn bạn đã tham gia."]);
    await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });

    // Bug thật (production): SV gõ "tôi muốn kết thúc" như một câu TRẢ LỜI —
    // shouldClose (thuần theo thời gian/số câu) không biết gì về việc đó,
    // buổi thi kẹt in_progress mãi. forceEnd là lối thoát thật, không dựa vào
    // suy đoán ý định từ nội dung câu trả lời.
    const r = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      forceEnd: true,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r.ended).toBe(true);
    expect(r.assistantContent).toBe("Cảm ơn bạn đã tham gia.");
    // questionsAsked không tăng thêm — lời kết không tính là một câu hỏi mới.
    expect(r.questionsAsked).toBe(1);

    const attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: s.attemptId } });
    expect(attempt.status).toBe("submitted");

    const turns = await prisma.oralExamTurn.findMany({
      where: { attemptId: s.attemptId },
      orderBy: { createdAt: "asc" },
    });
    // Không có turn "student" nào được ghi thêm — SV không gửi câu trả lời.
    expect(turns.map((t) => t.role)).toEqual(["examiner", "examiner"]);
  });

  it("forceEnd bypasses the empty-message check even on the opening turn", async () => {
    const s = await setup("t12");
    const { compute } = scriptedChat(["Buổi vấn đáp kết thúc ngay từ đầu."]);
    const r = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      forceEnd: true,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r.ended).toBe(true);
    expect(r.questionsAsked).toBe(0);
    const attempt = await prisma.examAttempt.findUniqueOrThrow({ where: { id: s.attemptId } });
    expect(attempt.status).toBe("submitted");
  });

  it("does not block on the student's personal token wallet (scope oral_exam)", async () => {
    const s = await setup("t10");
    // Rút cạn ví cá nhân — scope mặc định ("tutor") sẽ chặn ngay tại đây.
    await chargeTokens(s.learnerId, DEFAULT_MONTHLY_TOKENS_LEARNER, null);
    await expect(assertWithinCaps(s.learnerId)).rejects.toBeInstanceOf(AiTutorError);

    // scope "oral_exam" phải KHÔNG bị chặn dù ví đã cạn.
    await expect(assertWithinCaps(s.learnerId, prisma, "oral_exam")).resolves.toBeUndefined();

    const { compute } = scriptedChat(["Câu hỏi mở đầu."]);
    const r = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r.questionsAsked).toBe(1);
  });

  it("ví người tạo đề cạn giữa lượt ⇒ lượt vẫn chạy tiếp", async () => {
    const s = await setup("t11");
    await chargeTokens(s.ownerId, 1_000_000_000, null);
    const { compute } = scriptedChat(["Câu hỏi mở đầu.", "Câu hỏi tiếp."]);
    const r1 = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: null,
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r1.questionsAsked).toBe(1);
    const r2 = await runOralExamTurn({
      attemptId: s.attemptId,
      studentUserId: s.learnerId,
      studentMessage: "Em trả lời.",
      computeChat: compute,
      computeEmbed: fakeEmbed(),
    });
    expect(r2.questionsAsked).toBe(2);
  });
});
