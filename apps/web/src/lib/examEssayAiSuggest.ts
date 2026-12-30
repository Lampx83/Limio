import { prisma } from "@feedbackme/db";
import {
  assertCanEditExam,
  ExamError,
  essayAnswerText,
  hashRubric,
  parseEssayGradeResponse,
  readQuotedInstruction,
  rubricOfConfig,
  saveExamAnswerAiSuggestion,
} from "@feedbackme/core-lms";
import {
  AiTutorError,
  DEFAULT_MODEL,
  GRADING_MAX_OUTPUT_TOKENS,
  assertWithinCaps,
  fenceStudentText,
  gradingGuardRules,
  newFenceCode,
  recordAiUsage,
} from "@feedbackme/core-feedback";
import { removeGradingInstructions } from "@feedbackme/shared-types";
import { getOpenaiClient } from "@/lib/openaiClient";

/**
 * Một lượt "gợi ý điểm bằng AI" cho MỘT bài làm tự luận/trả lời ngắn trong đề thi
 * (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md) — dùng chung cho nút "Gợi ý chấm" từng bài
 * (`/api/exam-answers/[id]/suggest-grade`) và chấm hàng loạt (`examAiGradeBatchJob`), nên hai đường chấm giống hệt
 * nhau: cùng quyền, cùng prompt, cùng hạn mức, cùng cách đọc phản hồi. Không có đường chấm AI thứ hai.
 *
 * Chỉ LƯU ĐỀ XUẤT (`ExamAnswerAiSuggestion`), không bao giờ ghi điểm chốt. Lỗi được NÉM (`CourseAuthzError`,
 * `ExamError`, `AiTutorError`, `Error("openai_not_configured")`) để tầng gọi tự ánh xạ.
 */
export type ExamEssayChatFn = (messages: { role: "system" | "user"; content: string }[]) => Promise<{
  content: string;
  inputTokens: number;
  outputTokens: number;
}>;

export type ExamEssaySuggestResult =
  | { kind: "ok"; suggestedScore: number; reasoning: string; tokens: number; hadRubric: boolean; suspectedInstruction: string | null }
  /** Học viên không trả lời: không gọi AI, không trừ ví, không tạo đề xuất. */
  | { kind: "empty" }
  /** AI trả sai khuôn nên không có điểm đọc được: KHÔNG lưu gì, nhưng token đã tiêu thật. */
  | { kind: "unreadable"; tokens: number };

/** Tăng số khi đổi lời đề chấm (test nhắc khi quên), rồi thêm một dòng ở docs/du-lieu-nghien-cuu.md. */
export const ESSAY_GRADING_PROMPT_VERSION = "essay-grading-2";

/** Bài chỉ có câu nhắn người chấm: gỡ đi thì không còn gì để chấm. */
const NO_ANSWER_LEFT = "(không có nội dung trả lời)";

/** Lời gửi AI cho một bài. Bài làm được rào lại vì là chữ của người học, không phải lời dặn (xem gradingGuard.ts). */
export function buildEssayGradingMessages(
  i: { type: string; maxPoints: number; rubric: string; minWords?: number; prompt: string; text: string },
  fence = newFenceCode(),
): { role: "system" | "user"; content: string }[] {
  const system =
    "Bạn là trợ lý chấm bài. Trả về DUY NHẤT một khối JSON dạng " +
    '{"instructionToGrader": string|null, "suggestedScore": number, "reasoning": string}. ' +
    "suggestedScore phải nằm trong khoảng 0 đến điểm tối đa. " +
    "reasoning là nhận xét ngắn gọn dưới 120 từ, tiếng Việt, viết để có thể đưa thẳng cho người học đọc " +
    `(không nhắc tới việc chấm bằng AI).\n\n${gradingGuardRules(fence)}`;
  const user = [
    `Loại câu hỏi: ${i.type}`,
    `Điểm tối đa: ${i.maxPoints}`,
    i.rubric.trim() ? `Rubric: ${i.rubric.trim()}` : "Rubric: (giảng viên chưa nhập — chấm theo đề bài)",
    i.minWords ? `Yêu cầu số từ tối thiểu: ${i.minWords}` : null,
    "",
    `Đề bài:\n${i.prompt}`,
    "",
    `Bài làm:\n${fenceStudentText(i.text, fence)}`,
    "",
    "Hết bài làm. Chấm theo rubric và đề bài ở trên, rồi trả JSON.",
  ]
    .filter((x) => x !== null)
    .join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

async function defaultChat(userId: string, answerId: string): Promise<ExamEssayChatFn> {
  const openai = await getOpenaiClient({
    feature: "exam_essay.suggest_grade",
    userId,
    refType: "exam_answer",
    refId: answerId,
    promptVersion: ESSAY_GRADING_PROMPT_VERSION,
  }); // ném Error("openai_not_configured") nếu thiếu khoá
  return async (messages) => {
    // Trần đầu ra đủ chứa JSON điểm + lý do: trần thấp từng làm JSON bị cắt và điểm mất (sự cố chấm vấn đáp 28/11/2026).
    const completion = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
      messages,
      response_format: { type: "json_object" },
      temperature: 0.2,
      max_tokens: GRADING_MAX_OUTPUT_TOKENS,
    });
    return {
      content: completion.choices[0]?.message?.content ?? "",
      inputTokens: completion.usage?.prompt_tokens ?? 0,
      outputTokens: completion.usage?.completion_tokens ?? 0,
    };
  };
}

export async function suggestForExamAnswer(
  userId: string,
  answerId: string,
  opts: { batchId?: string | null; chat?: ExamEssayChatFn } = {},
): Promise<ExamEssaySuggestResult> {
  const answer = await prisma.examAnswer.findUnique({
    where: { id: answerId },
    select: {
      id: true,
      questionId: true,
      answerJson: true,
      question: { select: { type: true, prompt: true, points: true, config: true } },
      attempt: { select: { exam: { select: { courseId: true, createdById: true, ownerContentItemId: true } } } },
    },
  });
  if (!answer) throw new ExamError("answer_not_found");
  await assertCanEditExam(userId, answer.attempt.exam); // ném CourseAuthzError
  if (answer.question.type !== "essay" && answer.question.type !== "short_answer") {
    throw new ExamError("not_manual_gradable");
  }

  const text = essayAnswerText(answer.answerJson).trim();
  if (!text) return { kind: "empty" };

  const cfg = answer.question.config as { rubric?: string; minWords?: number } | null;
  const rubric = rubricOfConfig(cfg);
  const maxPoints = answer.question.points;

  // Lấy máy chủ chat TRƯỚC khi kiểm hạn mức để thiếu cấu hình báo đúng lỗi, rồi kiểm trần hệ thống + ví của người bấm.
  const chat = opts.chat ?? (await defaultChat(userId, answerId));
  // Gọi thẳng LLM nên phải tự kiểm hạn mức và tự ghi sổ (nếu không, token tiêu không hiện trong AiUsageLog).
  await assertWithinCaps(userId, prisma, "generator");

  // Câu nhắn người chấm được gỡ trước khi gửi, nên không kéo được điểm. Mô hình chỉ ra thêm câu nào mà quy tắc chưa
  // bắt được thì gỡ tiếp và chấm lại đúng một lần.
  const first = removeGradingInstructions(text);
  const ask = async (sent: string) => {
    let res;
    try {
      res = await chat(
        buildEssayGradingMessages({
          type: answer.question.type,
          maxPoints,
          rubric,
          minWords: cfg?.minWords,
          prompt: answer.question.prompt,
          text: sent.trim() || NO_ANSWER_LEFT,
        }),
      );
    } catch (e) {
      throw new AiTutorError("openai_error", (e as Error).message, e);
    }
    // Ghi sổ token NGAY, kể cả khi phản hồi sai khuôn: token đã tiêu thật.
    await recordAiUsage(userId, DEFAULT_MODEL, res.inputTokens, res.outputTokens);
    return { ...res, tokens: res.inputTokens + res.outputTokens, quoted: readQuotedInstruction(sent, res.content) };
  };

  let res = await ask(first.text);
  let tokens = res.tokens;
  let suspectedInstruction = first.removed[0] ?? null;
  if (res.quoted) {
    suspectedInstruction ??= res.quoted;
    res = await ask(removeGradingInstructions(first.text, res.quoted).text);
    tokens += res.tokens;
  }

  const parsed = parseEssayGradeResponse(res.content, maxPoints);
  if (parsed.score === null) return { kind: "unreadable", tokens };

  await saveExamAnswerAiSuggestion({
    answerId,
    questionId: answer.questionId,
    suggestedScore: parsed.score,
    reasoning: parsed.reasoning,
    rubricHash: hashRubric(rubric),
    hadRubric: rubric.trim().length > 0,
    suspectedInstruction,
    tokensUsed: tokens,
    batchId: opts.batchId ?? null,
  });
  return {
    kind: "ok",
    suggestedScore: parsed.score,
    reasoning: parsed.reasoning,
    tokens,
    hadRubric: rubric.trim().length > 0,
    suspectedInstruction,
  };
}
