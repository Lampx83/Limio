import { getAudioTranscriptsForPassages, transcriptKeysInDoc } from "./passageAssets";
import { assertCanEditCourse, assertCanGradeCourse } from "../courses/authz";
import { answerKeyText, type AnswerKeyText } from "./answerKey";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { isUserEnrolled } from "../learning/enroll";
import { emitEvent } from "../learning/events";
import { gradeExamAnswer } from "./grading";
import { toPublicQuestionConfig, withReviewTokens } from "./public-config";
import { isPlacementExam } from "../courses/placement/gate";
import { ExamError } from "./types";

/**
 * LANG G5e — LUYỆN ĐỀ theo kỹ năng. Một bộ đề, hai cách chạy: thi thử (ép giờ, không quay lại) và
 * luyện đề (tự chọn phạm vi, không ép giờ, quay lại tự do, xem đáp án ngay).
 *
 * Dùng bảng RIÊNG (ExamPracticeSession/Answer), không phải ExamAttempt: lượt luyện không có giờ ép
 * buộc, không bị cron tự nộp, không vào bảng điểm/giám sát/thống kê của giảng viên, và — quan trọng
 * nhất — endpoint "Kiểm tra" (lộ đáp án đúng) không thể dùng cho lượt thi thử vì id lượt thi không
 * thuộc bảng này. Không cấp XP; phát event kèm thẻ kỹ năng để sau này nuôi BKT, nhưng CHƯA nuôi.
 */

const EPS = 1e-9;
const SKILLS = ["listening", "speaking", "reading", "writing"] as const;
type Skill = (typeof SKILLS)[number];

export type PracticeFilter = "all" | "unanswered" | "wrong";

const StartInput = z.object({
  sectionIds: z.array(z.string().uuid()).max(50).optional(),
  skills: z.array(z.enum(SKILLS)).max(4).optional(),
  all: z.boolean().optional(),
  filter: z.enum(["all", "unanswered", "wrong"]).optional(),
  timed: z.boolean().optional(),
  checkEnabled: z.boolean().optional(),
  retryOfSessionId: z.string().uuid().optional(),
});
export type StartPracticeInput = z.input<typeof StartInput>;

interface ScopeQuestion {
  id: string;
  type: string;
  prompt: string;
  points: number;
  passageId: string | null;
  config: unknown;
  sectionId: string;
  sectionTitle: string;
  languageSkill: Skill | null;
}

interface Scope {
  sectionIds: string[];
  questionIds: string[];
  filter: PracticeFilter;
  retryOfSessionId?: string | null;
}

const isManualType = (t: string) => t === "essay" || t === "short_answer";

async function loadPracticeExam(userId: string, examId: string, db: PrismaClient) {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: { id: true, courseId: true, title: true, status: true, kind: true, mockMode: true, allowPractice: true },
  });
  if (!exam) throw new ExamError("exam_not_found");
  if (!exam.courseId || !(await isUserEnrolled(userId, exam.courseId, db))) throw new ExamError("not_enrolled");
  if (exam.status !== "published" || exam.kind !== "written" || !exam.mockMode || !exam.allowPractice || (await isPlacementExam(examId, db))) {
    // Đề kiểm tra đầu vào không luyện được: luyện đề cho xem đáp án.
    throw new ExamError("practice_disabled");
  }
  return exam;
}

/** Mọi câu của đề, theo thứ tự phần rồi thứ tự trong phần. */
async function loadExamQuestions(examId: string, db: PrismaClient): Promise<ScopeQuestion[]> {
  const sections = await db.examSection.findMany({
    where: { examId },
    orderBy: { orderIndex: "asc" },
    select: {
      id: true,
      title: true,
      languageSkill: true,
      items: {
        orderBy: { orderInSection: "asc" },
        select: { question: { select: { id: true, type: true, prompt: true, points: true, passageId: true, config: true } } },
      },
    },
  });
  return sections.flatMap((s) =>
    s.items.map((i) => ({
      ...i.question,
      sectionId: s.id,
      sectionTitle: s.title,
      languageSkill: s.languageSkill as Skill | null,
    })),
  );
}

/** Đáp án mới nhất của học viên cho từng câu của đề, qua mọi buổi luyện. */
async function loadHistory(userId: string, examId: string, db: PrismaClient) {
  const rows = await db.examPracticeAnswer.findMany({
    where: { session: { userId, examId } },
    orderBy: { updatedAt: "desc" },
    select: { questionId: true, isCorrect: true },
  });
  const latest = new Map<string, boolean | null>();
  for (const r of rows) if (!latest.has(r.questionId)) latest.set(r.questionId, r.isCorrect);
  return latest;
}

export async function getPracticeOverview(userId: string, examId: string, db: PrismaClient = prisma) {
  const exam = await loadPracticeExam(userId, examId, db);
  const [questions, history, inProgress] = await Promise.all([
    loadExamQuestions(examId, db),
    loadHistory(userId, examId, db),
    db.examPracticeSession.findFirst({
      where: { userId, examId, status: "in_progress" },
      select: { id: true, startedAt: true, scope: true, _count: { select: { answers: true } } },
    }),
  ]);
  const sections = new Map<string, { id: string; title: string; languageSkill: Skill | null; questionCount: number; unansweredCount: number; wrongCount: number }>();
  for (const q of questions) {
    const s = sections.get(q.sectionId) ?? { id: q.sectionId, title: q.sectionTitle, languageSkill: q.languageSkill, questionCount: 0, unansweredCount: 0, wrongCount: 0 };
    s.questionCount++;
    if (!history.has(q.id)) s.unansweredCount++;
    else if (history.get(q.id) === false) s.wrongCount++;
    sections.set(q.sectionId, s);
  }
  return {
    examId,
    title: exam.title,
    sections: [...sections.values()],
    inProgress: inProgress
      ? {
          sessionId: inProgress.id,
          startedAt: inProgress.startedAt,
          answered: inProgress._count.answers,
          total: ((inProgress.scope as unknown as Scope).questionIds ?? []).length,
        }
      : null,
  };
}

export async function startPracticeSession(
  userId: string,
  examId: string,
  rawInput: StartPracticeInput,
  db: PrismaClient = prisma,
): Promise<{ sessionId: string; resumed: boolean; questionCount: number }> {
  const parsed = StartInput.safeParse(rawInput);
  if (!parsed.success) throw new ExamError("validation_failed", parsed.error.flatten());
  const input = parsed.data;
  await loadPracticeExam(userId, examId, db);

  // Một buổi dở mỗi đề: bắt đầu lại thì tiếp tục buổi đó (muốn buổi khác phải bỏ buổi này).
  const existing = await db.examPracticeSession.findFirst({ where: { userId, examId, status: "in_progress" } });
  if (existing) {
    return { sessionId: existing.id, resumed: true, questionCount: ((existing.scope as unknown as Scope).questionIds ?? []).length };
  }

  const questions = await loadExamQuestions(examId, db);
  let chosen: ScopeQuestion[];
  let filter: PracticeFilter = input.filter ?? "all";
  let retryOf: string | null = null;

  if (input.retryOfSessionId) {
    const prev = await db.examPracticeSession.findUnique({ where: { id: input.retryOfSessionId } });
    if (!prev || prev.userId !== userId || prev.examId !== examId) throw new ExamError("practice_session_not_found");
    const result = await computePracticeResult(prev.id, db);
    const wrongIds = new Set(result.wrong.map((w) => w.questionId));
    chosen = questions.filter((q) => wrongIds.has(q.id));
    filter = "wrong";
    retryOf = prev.id;
  } else {
    const sectionIds = new Set<string>();
    const skillSet = new Set<string>(input.skills ?? []);
    const examSectionIds = new Set(questions.map((q) => q.sectionId));
    for (const id of input.sectionIds ?? []) if (examSectionIds.has(id)) sectionIds.add(id);
    for (const q of questions) {
      if (input.all || (q.languageSkill && skillSet.has(q.languageSkill))) sectionIds.add(q.sectionId);
    }
    chosen = questions.filter((q) => sectionIds.has(q.sectionId));
    if (filter !== "all") {
      const history = await loadHistory(userId, examId, db);
      chosen = chosen.filter((q) => (filter === "unanswered" ? !history.has(q.id) : history.get(q.id) === false));
    }
  }
  if (chosen.length === 0) throw new ExamError("practice_scope_empty");

  const scope: Scope = {
    sectionIds: [...new Set(chosen.map((q) => q.sectionId))],
    questionIds: chosen.map((q) => q.id),
    filter,
    retryOfSessionId: retryOf,
  };
  try {
    const created = await db.examPracticeSession.create({
      data: {
        examId,
        userId,
        scope: scope as unknown as Prisma.InputJsonValue,
        checkEnabled: input.checkEnabled ?? true,
        timed: input.timed ?? false,
      },
      select: { id: true },
    });
    return { sessionId: created.id, resumed: false, questionCount: chosen.length };
  } catch (e) {
    // Hai yêu cầu song song: chỉ mục duy nhất giữ đúng một buổi dở — trả về buổi đã có.
    if ((e as { code?: string }).code === "P2002") {
      const again = await db.examPracticeSession.findFirst({ where: { userId, examId, status: "in_progress" } });
      if (again) return { sessionId: again.id, resumed: true, questionCount: ((again.scope as unknown as Scope).questionIds ?? []).length };
    }
    throw e;
  }
}

async function loadOwnedSession(userId: string, sessionId: string, db: PrismaClient) {
  const s = await db.examPracticeSession.findUnique({ where: { id: sessionId } });
  if (!s || s.userId !== userId) throw new ExamError("practice_session_not_found");
  return s;
}

function stableHash(v: unknown): string {
  const stable = JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.keys(x as Record<string, unknown>).sort().reduce<Record<string, unknown>>((a, k) => ((a[k] = (x as Record<string, unknown>)[k]), a), {})
      : x,
  );
  return createHash("sha256").update(stable ?? "null").digest("hex");
}

export async function getPracticeSession(userId: string, sessionId: string, db: PrismaClient = prisma) {
  const s = await loadOwnedSession(userId, sessionId, db);
  const scope = s.scope as unknown as Scope;
  const all = await loadExamQuestions(s.examId, db);
  const byId = new Map(all.map((q) => [q.id, q]));
  const questions = scope.questionIds.map((id) => byId.get(id)).filter((q): q is ScopeQuestion => !!q);
  const passageIds = [...new Set(questions.map((q) => q.passageId).filter((x): x is string => !!x))];
  const [passages, answers] = await Promise.all([
    passageIds.length
      ? db.examPassage.findMany({
          where: { id: { in: passageIds } },
          orderBy: { orderIndex: "asc" },
          select: { id: true, title: true, contentJson: true },
        })
      : Promise.resolve([]),
    db.examPracticeAnswer.findMany({
      where: { sessionId },
      select: { questionId: true, answerJson: true, isCorrect: true, checkedAt: true, aiFeedback: true, audioKey: true },
    }),
  ]);
  return {
    sessionId: s.id,
    examId: s.examId,
    status: s.status,
    timed: s.timed,
    checkEnabled: s.checkEnabled,
    startedAt: s.startedAt,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      points: q.points,
      passageId: q.passageId,
      sectionId: q.sectionId,
      sectionTitle: q.sectionTitle,
      languageSkill: q.languageSkill,
      // Cấu hình CÔNG KHAI: đáp án đúng chỉ trả về sau khi kiểm tra (checkPracticeAnswer).
      config: toPublicQuestionConfig(q.type, q.config, `${userId}:${q.id}`),
    })),
    passages: await withTranscripts(s.examId, passages, db),
    answers: answers.map((a) => ({
      questionId: a.questionId,
      answerJson: a.answerJson,
      checked: a.checkedAt !== null,
      isCorrect: a.isCorrect,
      // Bản ghi âm và góp ý AI của chính học viên (Bài luyện, câu mở): để tải lại trang khôi phục. Khoá tệp không lộ ra ngoài.
      hasAudio: a.audioKey !== null,
      aiFeedback: publicAiFeedback(a.aiFeedback),
    })),
  };
}

/** Góp ý AI đưa xuống trình duyệt học viên: bỏ phần nội bộ (toạ độ SSMMD `coding`, số mục bị bộ lọc loại `dropped`). */
export function publicAiFeedback(raw: unknown): unknown | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { coding: _coding, dropped: _dropped, ...rest } = raw as Record<string, unknown>;
  return rest;
}

export interface PracticeEmbed {
  examId: string;
  title: string;
  /** Ngôn ngữ của khoá chứa đề (để giao diện biết có hiện bộ câu tiếng Anh cố định hay không). Thiếu = không rõ. */
  courseLanguage?: string | null;
  /** null = chưa có buổi luyện dở: buổi chỉ được tạo khi học viên chọn đáp án đầu tiên. */
  sessionId: string | null;
  checkEnabled: boolean;
  timed: boolean;
  questions: Array<{
    id: string;
    type: string;
    prompt: string;
    points: number;
    passageId: string | null;
    sectionTitle: string;
    languageSkill: string | null;
    /** Cấu hình CÔNG KHAI: không có đáp án đúng, giải thích hay dẫn chứng. */
    config: Record<string, unknown>;
  }>;
  passages: Array<{ id: string; title: string; contentJson: unknown; transcripts?: Record<string, string> }>;
  answers: Array<{
    questionId: string;
    answerJson: unknown;
    checked: boolean;
    isCorrect: boolean | null;
    /** Câu mở: học viên đã ghi âm câu trả lời (nghe lại qua route audio). */
    hasAudio: boolean;
    /** Câu mở: góp ý AI đã sinh cho câu trả lời hiện tại (null = chưa có). */
    aiFeedback: unknown | null;
  }>;
}

/**
 * LANG đợt 3b — dữ liệu để NHÚNG bài luyện vào trang bài học. Chỉ ĐỌC, không tạo buổi luyện. Có buổi dở thì dùng
 * đúng phạm vi và đáp án của buổi đó; chưa có thì trả cả đề để học viên làm ngay (buổi được tạo khi chọn đáp án
 * đầu tiên). Cùng điều kiện với luyện đề thường: ghi danh, đề thi thử đã xuất bản, bật "Cho luyện đề"
 * (ném `ExamError`: not_enrolled / practice_disabled / exam_not_found).
 */
export async function getPracticeForEmbed(userId: string, examId: string, db: PrismaClient = prisma): Promise<PracticeEmbed> {
  const exam = await loadPracticeExam(userId, examId, db);
  const open = await db.examPracticeSession.findFirst({ where: { userId, examId, status: "in_progress" }, select: { id: true } });
  if (open) {
    const s = await getPracticeSession(userId, open.id, db);
    return {
      examId,
      title: exam.title,
      courseLanguage: await courseLanguageOfExam(examId, db),
      sessionId: s.sessionId,
      checkEnabled: s.checkEnabled,
      timed: s.timed,
      questions: s.questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        points: q.points,
        passageId: q.passageId,
        sectionTitle: q.sectionTitle,
        languageSkill: q.languageSkill,
        config: q.config as Record<string, unknown>,
      })),
      passages: await embedPassages(examId, db),
      answers: s.answers,
    };
  }
  return buildFreshEmbed(examId, exam.title, userId, db);
}

/**
 * Mọi đoạn văn của đề (theo thứ tự), kể cả đoạn chỉ có bài nghe/đọc mà không có câu hỏi nào ("Listen and repeat"). Trước đây chỉ nạp đoạn có
 * câu hỏi trỏ tới nên đoạn không câu hỏi biến mất khỏi bài luyện nhúng.
 */
async function embedPassages(examId: string, db: PrismaClient) {
  const all = await db.examPassage.findMany({ where: { examId }, orderBy: { orderIndex: "asc" }, select: { id: true, title: true, contentJson: true } });
  return withTranscripts(examId, all, db);
}

/** Ngôn ngữ của khoá chứa đề (null nếu đề không thuộc khoá hoặc khoá chưa đặt). */
async function courseLanguageOfExam(examId: string, db: PrismaClient): Promise<string | null> {
  const e = await db.exam.findUnique({ where: { id: examId }, select: { course: { select: { language: true } } } });
  return e?.course?.language ?? null;
}

/** Dữ liệu nhúng khi CHƯA có buổi luyện dở: cả đề, cấu hình công khai (không đáp án), chưa có đáp án nào. */
/** `seed`: hạt xáo trộn (mã học viên) — cùng hạt với getPracticeSession nên thứ tự giữ nguyên khi buổi luyện được tạo. */
async function buildFreshEmbed(examId: string, title: string, seed: string, db: PrismaClient): Promise<PracticeEmbed> {
  const all = await loadExamQuestions(examId, db);
  return {
    examId,
    title,
    courseLanguage: await courseLanguageOfExam(examId, db),
    sessionId: null,
    checkEnabled: true,
    timed: false,
    questions: all.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      points: q.points,
      passageId: q.passageId,
      sectionTitle: q.sectionTitle,
      languageSkill: q.languageSkill,
      config: toPublicQuestionConfig(q.type, q.config, `${seed}:${q.id}`) as Record<string, unknown>,
    })),
    passages: await embedPassages(examId, db),
    answers: [],
  };
}

/**
 * Gắn transcript của các audio vào từng đoạn (khoá = tên tệp). Luyện đề và Bài luyện không tính điểm chính thức nên học viên được
 * tự mở/ẩn transcript bất cứ lúc nào (thầy chốt 10/11/2026); đường thi thử có giờ không đi qua hàm này.
 */
async function withTranscripts<P extends { id: string; title: string; contentJson: unknown }>(
  examId: string,
  passages: P[],
  db: PrismaClient,
): Promise<Array<P & { transcripts: Record<string, string> }>> {
  const all = await getAudioTranscriptsForPassages(examId, passages, db);
  return passages.map((p) => {
    const mine: Record<string, string> = {};
    const k = transcriptKeysInDoc(p.contentJson);
    for (const f of [...k.audio, ...k.video]) if (all[f]) mine[f] = all[f]!;
    return { ...p, transcripts: mine };
  });
}

/**
 * Xem trước của GIẢNG VIÊN cho khối Bài luyện: trả đúng dữ liệu nhúng học viên nhận (cấu hình công khai, không đáp án), không
 * tạo buổi luyện và không ghi gì. Chỉ đề CÓ CHỦ, và chỉ người sửa được khoá chứa đề.
 */
export async function getPracticePreview(actorUserId: string, examId: string, db: PrismaClient = prisma): Promise<PracticeEmbed> {
  const exam = await loadOwnedPracticeForPreview(actorUserId, examId, db);
  return buildFreshEmbed(examId, exam.title, actorUserId, db);
}

async function loadOwnedPracticeForPreview(actorUserId: string, examId: string, db: PrismaClient) {
  const exam = await db.exam.findUnique({ where: { id: examId }, select: { id: true, title: true, courseId: true, ownerContentItemId: true } });
  if (!exam || !exam.ownerContentItemId || !exam.courseId) throw new ExamError("exam_not_found");
  await assertCanEditCourse(actorUserId, exam.courseId, db);
  return exam;
}

/** Kiểm tra một đáp án ở chế độ xem trước: chấm như học viên nhưng KHÔNG lưu đáp án, KHÔNG phát sự kiện, KHÔNG ghi nhận kỹ năng. */
export async function previewPracticeCheck(
  actorUserId: string,
  examId: string,
  questionId: string,
  answerJson: unknown,
  db: PrismaClient = prisma,
): Promise<PracticeCheck> {
  await loadOwnedPracticeForPreview(actorUserId, examId, db);
  const q = (await loadExamQuestions(examId, db)).find((x) => x.id === questionId);
  if (!q) throw new ExamError("validation_failed", { reason: "question_not_in_exam" });
  const g = gradeExamAnswer(q.type as Parameters<typeof gradeExamAnswer>[0], q.config, answerJson, q.points);
  if (g.needsGrading || g.autoScore === null) return { isCorrect: null, score: null, maxScore: q.points, manual: true, config: withReviewTokens(q.type, q.config) };
  const isCorrect = q.points > 0 && g.autoScore >= q.points - EPS;
  return { isCorrect, score: g.autoScore, maxScore: q.points, manual: false, config: withReviewTokens(q.type, q.config) };
}

export async function savePracticeAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  answerJson: unknown,
  db: PrismaClient = prisma,
): Promise<void> {
  const s = await loadOwnedSession(userId, sessionId, db);
  if (s.status !== "in_progress") throw new ExamError("practice_session_closed");
  if (answerJson === undefined) throw new ExamError("validation_failed");
  const scope = s.scope as unknown as Scope;
  if (!scope.questionIds.includes(questionId)) throw new ExamError("validation_failed", { reason: "question_not_in_scope" });
  const existing = await db.examPracticeAnswer.findUnique({ where: { sessionId_questionId: { sessionId, questionId } } });
  if (existing && stableHash(existing.answerJson) === stableHash(answerJson)) return; // không đổi
  await db.examPracticeAnswer.upsert({
    where: { sessionId_questionId: { sessionId, questionId } },
    create: { sessionId, questionId, answerJson: answerJson as Prisma.InputJsonValue },
    // Đổi đáp án → phải kiểm tra lại, và góp ý AI của đáp án cũ không còn đúng. Bản ghi âm cuối cùng được giữ (học viên có thể
    // chỉnh chữ sau khi nói; muốn thay thì ghi âm lại).
    update: { answerJson: answerJson as Prisma.InputJsonValue, isCorrect: null, score: null, checkedAt: null, ...CLEAR_AI_FEEDBACK },
  });
}

const CLEAR_AI_FEEDBACK = { aiFeedback: Prisma.DbNull, aiFeedbackHash: null, aiFeedbackAt: null } as const;

export interface PracticeVoiceContext {
  examId: string;
  courseId: string;
  /** Mã ngôn ngữ của khoá (`Course.language`), để chuyển chữ đúng thứ tiếng. */
  language: string;
  /** Khoá bật chế độ ngoại ngữ: góp ý AI chỉ dành cho khoá này. */
  languageMode: boolean;
  voiceAnswer: boolean;
  aiFeedback: boolean;
  /** Khoá tệp ghi âm hiện có của câu này (nếu có) để tầng gọi xoá khi thay bằng bản mới. */
  previousAudioKey: string | null;
}

/**
 * Bài luyện nhúng — kiểm tra và nạp ngữ cảnh để học viên trả lời CÂU MỞ bằng giọng nói. Chỉ chủ buổi luyện; buổi phải còn
 * dở; câu thuộc phạm vi buổi, loại `essay` và không tắt `voiceAnswer`. Lỗi → `ExamError` (không tồn tại/không phải chủ →
 * practice_session_not_found; buổi đóng → practice_session_closed; còn lại → validation_failed kèm `reason`).
 */
export async function getPracticeVoiceContext(
  userId: string,
  sessionId: string,
  questionId: string,
  db: PrismaClient = prisma,
): Promise<PracticeVoiceContext> {
  const s = await loadOwnedSession(userId, sessionId, db);
  if (s.status !== "in_progress") throw new ExamError("practice_session_closed");
  const scope = s.scope as unknown as Scope;
  if (!scope.questionIds?.includes(questionId)) throw new ExamError("validation_failed", { reason: "question_not_in_scope" });
  const q = await db.examQuestion.findUnique({ where: { id: questionId }, select: { type: true, config: true } });
  if (!q) throw new ExamError("validation_failed", { reason: "question_not_in_scope" });
  if (q.type !== "essay") throw new ExamError("validation_failed", { reason: "not_essay" });
  const cfg = (q.config && typeof q.config === "object" ? q.config : {}) as Record<string, unknown>;
  if (cfg.voiceAnswer === false) throw new ExamError("validation_failed", { reason: "voice_disabled" });
  const exam = await db.exam.findUnique({
    where: { id: s.examId },
    select: { courseId: true, course: { select: { language: true, languageMode: true } } },
  });
  if (!exam?.courseId || !exam.course) throw new ExamError("exam_not_found");
  const existing = await db.examPracticeAnswer.findUnique({
    where: { sessionId_questionId: { sessionId, questionId } },
    select: { audioKey: true },
  });
  return {
    examId: s.examId,
    courseId: exam.courseId,
    language: exam.course.language,
    languageMode: exam.course.languageMode,
    voiceAnswer: true,
    aiFeedback: cfg.aiFeedback !== false,
    previousAudioKey: existing?.audioKey ?? null,
  };
}

/**
 * Xem thử của giảng viên: được ghi âm và chuyển chữ cho một câu `essay` của Bài luyện (không buổi luyện, không lưu gì).
 * Cùng điều kiện với học viên: câu là `essay` và `voiceAnswer` bật. Chỉ người sửa được khoá chứa đề.
 */
export async function getPreviewVoiceContext(
  actorUserId: string,
  examId: string,
  questionId: string,
  db: PrismaClient = prisma,
): Promise<{ language: string | null }> {
  const exam = await loadOwnedPracticeForPreview(actorUserId, examId, db);
  const q = await db.examQuestion.findUnique({ where: { id: questionId }, select: { examId: true, type: true, config: true } });
  if (!q || q.examId !== examId) throw new ExamError("validation_failed", { reason: "question_not_in_exam" });
  if (q.type !== "essay") throw new ExamError("validation_failed", { reason: "not_essay" });
  const cfg = (q.config && typeof q.config === "object" ? q.config : {}) as Record<string, unknown>;
  if (cfg.voiceAnswer === false) throw new ExamError("validation_failed", { reason: "voice_disabled" });
  const course = await db.course.findUnique({ where: { id: exam.courseId! }, select: { language: true } });
  return { language: course?.language ?? null };
}

/**
 * Xem thử "Thử nói tự do" của GIẢNG VIÊN: không buổi luyện, không lưu gì. Chỉ người sửa được khoá chứa đề; câu phải là `essay` có `freechat`.
 * Trả cấu hình thô (core-feedback tự đọc và kiểm), ngôn ngữ và mức của khoá.
 */
export async function getPreviewFreeChatContext(
  actorUserId: string,
  examId: string,
  questionId: string,
  db: PrismaClient = prisma,
): Promise<{ freechat: unknown; language: string | null; levelBand: string | null }> {
  const exam = await loadOwnedPracticeForPreview(actorUserId, examId, db);
  const q = await db.examQuestion.findUnique({ where: { id: questionId }, select: { examId: true, type: true, config: true } });
  if (!q || q.examId !== examId) throw new ExamError("validation_failed", { reason: "question_not_in_exam" });
  if (q.type !== "essay") throw new ExamError("validation_failed", { reason: "not_essay" });
  const cfg = (q.config && typeof q.config === "object" ? q.config : {}) as Record<string, unknown>;
  if (!cfg.freechat) throw new ExamError("validation_failed", { reason: "not_freechat" });
  const course = await db.course.findUnique({ where: { id: exam.courseId! }, select: { language: true, levelBand: true } });
  return { freechat: cfg.freechat, language: course?.language ?? null, levelBand: course?.levelBand ?? null };
}

export interface PracticeVoiceAudioMeta {
  durationSec: number;
  mimeType: string;
  sizeBytes: number;
  /** Số liệu nhịp nói do bước chuyển chữ đo (cấu trúc do core-feedback quyết định). */
  metrics?: unknown;
}

/**
 * Lưu câu trả lời bằng giọng nói: `text` là bản chữ (cùng dạng `answerJson` của câu mở gõ tay, thêm `viaVoice: true`),
 * `audioKey` là khoá tệp ghi âm ở kho private (`practice-answers/<sessionId>/<tên>`). Mỗi lần ghi mới thay hẳn bản cũ: kết
 * quả kiểm tra và góp ý AI cũ bị xoá. Trả `previousAudioKey` để tầng gọi xoá tệp cũ khỏi kho (khác `audioKey` mới).
 */
export async function saveVoiceAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  input: { text: string; audioKey: string; audioMeta: PracticeVoiceAudioMeta },
  db: PrismaClient = prisma,
): Promise<{ previousAudioKey: string | null }> {
  const ctx = await getPracticeVoiceContext(userId, sessionId, questionId, db);
  const text = typeof input?.text === "string" ? input.text.trim() : "";
  const key = typeof input?.audioKey === "string" ? input.audioKey : "";
  if (!text || !key || !input.audioMeta) throw new ExamError("validation_failed", { reason: "voice_answer_invalid" });
  const answerJson = { text, viaVoice: true } as Prisma.InputJsonValue;
  const audioMeta = input.audioMeta as unknown as Prisma.InputJsonValue;
  await db.examPracticeAnswer.upsert({
    where: { sessionId_questionId: { sessionId, questionId } },
    create: { sessionId, questionId, answerJson, audioKey: key, audioMeta },
    update: { answerJson, audioKey: key, audioMeta, isCorrect: null, score: null, checkedAt: null, ...CLEAR_AI_FEEDBACK },
  });
  return { previousAudioKey: ctx.previousAudioKey === key ? null : ctx.previousAudioKey };
}

/**
 * Bản ghi âm của chính học viên cho phát lại. Chỉ chủ buổi luyện (kể cả buổi đã đóng: nghe lại bài của mình là quyền của
 * họ). Chưa ghi âm → null.
 */
export async function getPracticeAnswerAudio(
  userId: string,
  sessionId: string,
  questionId: string,
  db: PrismaClient = prisma,
): Promise<{ audioKey: string; mimeType: string } | null> {
  await loadOwnedSession(userId, sessionId, db);
  const a = await db.examPracticeAnswer.findUnique({
    where: { sessionId_questionId: { sessionId, questionId } },
    select: { audioKey: true, audioMeta: true },
  });
  if (!a?.audioKey) return null;
  const meta = (a.audioMeta && typeof a.audioMeta === "object" ? a.audioMeta : {}) as { mimeType?: unknown };
  return { audioKey: a.audioKey, mimeType: typeof meta.mimeType === "string" ? meta.mimeType : "audio/webm" };
}

export interface PracticeCheck {
  isCorrect: boolean | null;
  score: number | null;
  maxScore: number;
  /** true = câu chấm tay (tự luận): không có đúng/sai tự động. */
  manual: boolean;
  /** Cấu hình ĐẦY ĐỦ (gồm đáp án đúng) — chỉ trả về sau khi học viên đã trả lời. */
  config: unknown;
}

async function gradeAndStore(
  sessionId: string,
  examId: string,
  userId: string,
  q: ScopeQuestion,
  answer: { answerJson: unknown },
  db: PrismaClient,
): Promise<PracticeCheck> {
  const g = gradeExamAnswer(q.type as Parameters<typeof gradeExamAnswer>[0], q.config, answer.answerJson, q.points);
  if (g.needsGrading || g.autoScore === null) {
    await db.examPracticeAnswer.update({
      where: { sessionId_questionId: { sessionId, questionId: q.id } },
      data: { isCorrect: null, score: null, checkedAt: new Date() },
    });
    return { isCorrect: null, score: null, maxScore: q.points, manual: true, config: withReviewTokens(q.type, q.config) };
  }
  const isCorrect = q.points > 0 && g.autoScore >= q.points - EPS;
  await db.examPracticeAnswer.update({
    where: { sessionId_questionId: { sessionId, questionId: q.id } },
    data: { isCorrect, score: g.autoScore, checkedAt: new Date() },
  });
  const tags = await db.examQuestionSkillTag.findMany({ where: { questionId: q.id }, select: { skillId: true } });
  await emitEvent(
    userId,
    LearningEventType.ExamPracticeAnswered,
    {
      examId,
      sessionId,
      questionId: q.id,
      correct: isCorrect,
      score: g.autoScore,
      maxScore: q.points,
      languageSkill: q.languageSkill,
      skillIds: tags.map((t) => t.skillId),
    },
    { eventKey: `exam.practice.answered:${sessionId}:${q.id}:${stableHash(answer.answerJson)}` },
    db,
  );
  return { isCorrect, score: g.autoScore, maxScore: q.points, manual: false, config: withReviewTokens(q.type, q.config) };
}

export async function checkPracticeAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  db: PrismaClient = prisma,
): Promise<PracticeCheck> {
  const s = await loadOwnedSession(userId, sessionId, db);
  if (s.status !== "in_progress") throw new ExamError("practice_session_closed");
  if (!s.checkEnabled) throw new ExamError("practice_check_disabled");
  const scope = s.scope as unknown as Scope;
  if (!scope.questionIds.includes(questionId)) throw new ExamError("validation_failed", { reason: "question_not_in_scope" });
  const answer = await db.examPracticeAnswer.findUnique({ where: { sessionId_questionId: { sessionId, questionId } } });
  if (!answer) throw new ExamError("practice_not_answered");
  const q = (await loadExamQuestions(s.examId, db)).find((x) => x.id === questionId);
  if (!q) throw new ExamError("validation_failed");
  return gradeAndStore(sessionId, s.examId, userId, q, answer, db);
}

export interface PracticeResult {
  sessionId: string;
  examId: string;
  bySkill: { skill: string; correct: number; total: number; answered: number; manual: number }[];
  wrong: {
    questionId: string;
    prompt: string;
    answered: boolean;
    languageSkill: string | null;
    yourAnswer: unknown;
    config: unknown;
  }[];
}

async function computePracticeResult(sessionId: string, db: PrismaClient): Promise<PracticeResult> {
  const s = await db.examPracticeSession.findUniqueOrThrow({ where: { id: sessionId } });
  const scope = s.scope as unknown as Scope;
  const all = await loadExamQuestions(s.examId, db);
  const byId = new Map(all.map((q) => [q.id, q]));
  const answers = new Map((await db.examPracticeAnswer.findMany({ where: { sessionId } })).map((a) => [a.questionId, a]));
  const skills = new Map<string, { skill: string; correct: number; total: number; answered: number; manual: number }>();
  const wrong: PracticeResult["wrong"] = [];
  for (const id of scope.questionIds) {
    const q = byId.get(id);
    if (!q) continue;
    const key = q.languageSkill ?? "other";
    const agg = skills.get(key) ?? { skill: key, correct: 0, total: 0, answered: 0, manual: 0 };
    skills.set(key, agg);
    const a = answers.get(id);
    const manual = a ? a.checkedAt !== null && a.isCorrect === null && a.score === null : isManualType(q.type);
    if (manual) {
      if (a) agg.manual++;
      continue; // tự luận: không tính đúng/sai
    }
    agg.total++;
    if (a) agg.answered++;
    if (a?.isCorrect === true) agg.correct++;
    else {
      wrong.push({
        questionId: id,
        prompt: q.prompt,
        answered: !!a,
        languageSkill: q.languageSkill,
        yourAnswer: a?.answerJson ?? null,
        config: withReviewTokens(q.type, q.config),
      });
    }
  }
  return { sessionId, examId: s.examId, bySkill: [...skills.values()], wrong };
}

export async function getPracticeResult(userId: string, sessionId: string, db: PrismaClient = prisma): Promise<PracticeResult> {
  await loadOwnedSession(userId, sessionId, db);
  return computePracticeResult(sessionId, db);
}

/** Kết thúc buổi: chấm mọi đáp án chưa kiểm tra, ghi kết quả. Gọi lại không phát event thêm. */
export async function completePracticeSession(userId: string, sessionId: string, db: PrismaClient = prisma): Promise<PracticeResult> {
  const s = await loadOwnedSession(userId, sessionId, db);
  if (s.status === "abandoned") throw new ExamError("practice_session_closed");
  if (s.status === "in_progress") {
    const questions = new Map((await loadExamQuestions(s.examId, db)).map((q) => [q.id, q]));
    const answers = await db.examPracticeAnswer.findMany({ where: { sessionId, checkedAt: null } });
    for (const a of answers) {
      const q = questions.get(a.questionId);
      if (q) await gradeAndStore(sessionId, s.examId, userId, q, a, db);
    }
    await db.examPracticeSession.update({ where: { id: sessionId }, data: { status: "completed", completedAt: new Date() } });
    const r = await computePracticeResult(sessionId, db);
    await emitEvent(
      userId,
      LearningEventType.ExamPracticeCompleted,
      {
        examId: s.examId,
        sessionId,
        questionCount: ((s.scope as unknown as Scope).questionIds ?? []).length,
        correct: r.bySkill.reduce((n, x) => n + x.correct, 0),
        total: r.bySkill.reduce((n, x) => n + x.total, 0),
      },
      { eventKey: `exam.practice.completed:${sessionId}` },
      db,
    );
    return r;
  }
  return computePracticeResult(sessionId, db);
}

export async function abandonPracticeSession(userId: string, sessionId: string, db: PrismaClient = prisma): Promise<void> {
  const s = await loadOwnedSession(userId, sessionId, db);
  if (s.status !== "in_progress") return;
  await db.examPracticeSession.update({ where: { id: sessionId }, data: { status: "abandoned", completedAt: new Date() } });
}

export interface PracticeObservation {
  /** true = lượt quan sát này MỚI được ghi (gọi BKT); false = đã tính rồi hoặc không hợp lệ. */
  created: boolean;
  /** Đúng/sai của câu, theo dữ liệu đã chấm ở máy chủ (không lấy từ máy khách). */
  correct: boolean | null;
}

/**
 * LANG đợt 4 — ghi nhận lượt quan sát kỹ năng của MỘT câu làm trong Bài luyện nhúng ở bài `lessonId`. Chỉ ghi sự kiện
 * `exam.practice.observed` (eventKey theo buổi + câu nên mỗi câu chỉ tính LẦN KIỂM TRA ĐẦU TIÊN); việc cập nhật BKT do tầng
 * `apps/web` làm khi `created` (core-lms không import core-feedback, §4.3).
 *
 * Không tin `lessonId` từ máy khách. Liên kết chỉ hợp lệ khi: buổi của chính người gọi và còn dở hoặc vừa xong; câu thuộc
 * phạm vi buổi và đã được kiểm tra, chấm tự động được; bài hiển thị cho học viên, cùng khoá với đề, học viên đang ghi danh,
 * và bài có khối `exam_practice` không ẩn trỏ đúng đề của buổi. Sai thì trả `created: false`, không ném lỗi.
 */
export async function observePracticeAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  lessonId: string,
  db: PrismaClient = prisma,
): Promise<PracticeObservation> {
  const none: PracticeObservation = { created: false, correct: null };
  const s = await db.examPracticeSession.findUnique({ where: { id: sessionId } });
  if (!s || s.userId !== userId || s.status === "abandoned") return none;
  const scope = s.scope as unknown as Scope;
  if (!scope.questionIds?.includes(questionId)) return none;

  const answer = await db.examPracticeAnswer.findUnique({ where: { sessionId_questionId: { sessionId, questionId } } });
  if (!answer || answer.checkedAt === null || answer.isCorrect === null) return none;

  const exam = await db.exam.findUnique({ where: { id: s.examId }, select: { courseId: true } });
  if (!exam?.courseId) return none;
  const lesson = await db.lesson.findFirst({
    where: {
      id: lessonId,
      isHidden: false,
      module: { courseId: exam.courseId, isHidden: false },
      contentItems: { some: { type: "exam_practice", isHidden: false, ownedExam: { is: { id: s.examId } } } },
    },
    select: { id: true },
  });
  if (!lesson) return none;
  if (!(await isUserEnrolled(userId, exam.courseId, db))) return none;

  const r = await emitEvent(
    userId,
    LearningEventType.ExamPracticeObserved,
    { examId: s.examId, sessionId, questionId, lessonId, correct: answer.isCorrect },
    { courseId: exam.courseId, eventKey: `exam.practice.observed:${sessionId}:${questionId}` },
    db,
  );
  return { created: r.created, correct: answer.isCorrect };
}

export interface PracticeReviewItem {
  examId: string;
  title: string;
  /** Số câu mà lần trả lời GẦN NHẤT sai (câu tự luận chưa chấm không tính). */
  wrong: number;
}

/**
 * LANG đợt 4 — các đề thi thử đã bật "Cho luyện đề" của khoá mà học viên còn câu "nên làm lại". Rỗng khi chưa ghi
 * danh. Chỉ ĐỌC, chỉ dữ liệu của chính `userId`.
 */
export async function getPracticeReviewSummary(userId: string, courseId: string, db: PrismaClient = prisma): Promise<PracticeReviewItem[]> {
  if (!(await isUserEnrolled(userId, courseId, db))) return [];
  // owned-practice-ok: CỐ Ý gồm cả đề có chủ — câu sai ở Bài luyện cũng là "câu luyện nên làm lại".
  const exams = await db.exam.findMany({
    where: { courseId, status: "published", kind: "written", mockMode: true, allowPractice: true, placementOf: null },
    orderBy: { title: "asc" },
    take: 100,
    select: { id: true, title: true },
  });
  if (exams.length === 0) return [];
  const rows = await db.examPracticeAnswer.findMany({
    where: { session: { userId, examId: { in: exams.map((e) => e.id) } } },
    orderBy: { updatedAt: "desc" },
    select: { questionId: true, isCorrect: true, session: { select: { examId: true } } },
  });
  const latest = new Map<string, { examId: string; isCorrect: boolean | null }>();
  for (const r of rows) if (!latest.has(r.questionId)) latest.set(r.questionId, { examId: r.session.examId, isCorrect: r.isCorrect });
  const wrongBy = new Map<string, number>();
  for (const v of latest.values()) if (v.isCorrect === false) wrongBy.set(v.examId, (wrongBy.get(v.examId) ?? 0) + 1);
  return exams.flatMap((e) => (wrongBy.get(e.id) ? [{ examId: e.id, title: e.title, wrong: wrongBy.get(e.id)! }] : []));
}

export interface PracticeSkillSummary {
  sessionCount: number;
  lastAt: Date | null;
  skills: { skill: string; correct: number; total: number; pct: number }[];
}

/** Khối "Luyện đề" trên hồ sơ: độ chính xác theo kỹ năng, trên đáp án MỚI NHẤT của từng câu (đã chấm đúng/sai). */
export async function getPracticeSkillSummary(
  userId: string,
  courseId: string,
  db: PrismaClient = prisma,
): Promise<PracticeSkillSummary | null> {
  const completed = await db.examPracticeSession.findMany({
    where: { userId, status: "completed", exam: { courseId } },
    select: { id: true, examId: true, completedAt: true },
    orderBy: { completedAt: "desc" },
  });
  if (completed.length === 0) return null;
  const examIds = [...new Set(completed.map((c) => c.examId))];
  const skillOf = new Map<string, string>();
  for (const examId of examIds) for (const q of await loadExamQuestions(examId, db)) skillOf.set(q.id, q.languageSkill ?? "other");
  const rows = await db.examPracticeAnswer.findMany({
    where: { session: { userId, status: "completed", examId: { in: examIds } }, isCorrect: { not: null } },
    orderBy: { updatedAt: "desc" },
    select: { questionId: true, isCorrect: true },
  });
  const seen = new Set<string>();
  const agg = new Map<string, { correct: number; total: number }>();
  for (const r of rows) {
    if (seen.has(r.questionId)) continue;
    seen.add(r.questionId);
    const k = skillOf.get(r.questionId) ?? "other";
    const a = agg.get(k) ?? { correct: 0, total: 0 };
    a.total++;
    if (r.isCorrect) a.correct++;
    agg.set(k, a);
  }
  return {
    sessionCount: completed.length,
    lastAt: completed[0]!.completedAt,
    skills: [...agg.entries()].map(([skill, a]) => ({ skill, correct: a.correct, total: a.total, pct: Math.round((a.correct / a.total) * 100) })),
  };
}

/**
 * Chiếu lớp (docs/tieu-chi/hsk-che-do-chieu-lop.md, A6): bài luyện cho NGƯỜI DẠY của khoá (chủ, đồng giảng viên, giảng viên không sửa, trợ giảng).
 * Dữ liệu y như bản nhúng của học viên (cấu hình công khai, KHÔNG đáp án); đáp án chỉ ra qua `getPracticeAnswerKeyForTeaching` khi giáo viên bấm.
 * Không tạo buổi luyện, không ghi gì. Chỉ đề CÓ CHỦ (Bài luyện nhúng trong bài học).
 */
export async function getPracticeForTeaching(actorUserId: string, examId: string, db: PrismaClient = prisma): Promise<PracticeEmbed> {
  const exam = await db.exam.findUnique({ where: { id: examId }, select: { id: true, title: true, courseId: true, ownerContentItemId: true } });
  if (!exam || !exam.ownerContentItemId || !exam.courseId) throw new ExamError("exam_not_found");
  await assertCanGradeCourse(actorUserId, exam.courseId, db);
  return buildFreshEmbed(examId, exam.title, actorUserId, db);
}

/** Đáp án của một câu của Bài luyện nhúng, cho người dạy của khoá; chỉ trả chữ đã rút gọn, không trả `config` thô. */
export async function getPracticeAnswerKeyForTeaching(actorUserId: string, questionId: string, db: PrismaClient = prisma): Promise<AnswerKeyText> {
  const q = await db.examQuestion.findUnique({
    where: { id: questionId },
    select: { type: true, config: true, exam: { select: { courseId: true, ownerContentItemId: true } } },
  });
  if (!q || !q.exam.ownerContentItemId || !q.exam.courseId) throw new ExamError("exam_not_found");
  await assertCanGradeCourse(actorUserId, q.exam.courseId, db);
  return answerKeyText(q.type, q.config);
}
