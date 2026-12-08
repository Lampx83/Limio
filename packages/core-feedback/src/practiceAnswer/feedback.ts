import { randomUUID } from "node:crypto";
import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { DEFAULT_MODEL, assertWithinCaps, recordAiUsage } from "../aiTutor/aiTutor";
import { callJsonModel } from "../aiTutor/generators";
import { resolveFeedbackVariant } from "../variant";
import {
  MAX_AUDIO_BYTES,
  MAX_SPEAKING_SECONDS,
  SPEAKING_SECONDS_TOLERANCE,
  fluencyLevel,
  measureSpeech,
  whisperChargeTokens,
  type SpeechMetrics,
} from "../speaking/analysis";
import { bandGroupOf, mergeSpeechMetrics, parseSpeechMetrics } from "../speaking/fluency";
import {
  SPEAKING_STT_MODEL,
  openAiTranscriber,
  whisperLanguage,
  type AudioPayload,
  type TranscribeResult,
  type Transcriber,
} from "../speaking/feedback";
import type { OpenAiSource } from "../writing/feedback";
import { type FreeChatReply, emitFreeChatTurn, frameSpeechText, generateFreeChatReply, parseFreeChat, type FreeChatConfig } from "./freechat";
import {
  PRACTICE_PROMPT_VERSION,
  PRACTICE_SCHEMA,
  PracticeFeedbackError,
  buildPracticePrompts,
  feedbackLanguageOf,
  type FeedbackLanguage,
  hashPracticeInputs,
  normalizePracticeFeedback,
  readAnswerText,
  readSpeechMetrics,
  type PracticeFeedbackBody,
} from "./analysis";

/**
 * Câu mở (essay) của Bài luyện nhúng: trả lời bằng giọng nói + góp ý AI ngay khi học viên bấm "Kiểm tra".
 * Mọi khoản AI trừ ví của HỌC VIÊN. Không có bước giảng viên duyệt, không có trần số lượt (thầy chốt 11/11/2026) —
 * thay vào đó cùng đầu vào thì dùng lại bản cũ, không gọi AI, không trừ token.
 *
 * core-feedback không import core-lms: quyền (chủ buổi luyện), phạm vi câu hỏi và cấu hình câu `essay` được đọc
 * thẳng từ bảng qua Prisma; tầng web lo phần nào cần ExamError (phiên đã đóng, voiceAnswer tắt ở route).
 */

export interface PracticeVoiceResult {
  text: string;
  durationSec: number;
  metrics: SpeechMetrics;
}

export interface PracticeFeedbackResult {
  /** true = đầu vào không đổi nên trả bản cũ (không gọi AI, không trừ token). */
  reused: boolean;
  body: PracticeFeedbackBody;
}

type EssayCtx = {
  userId: string;
  examId: string;
  courseId: string;
  courseLanguage: string | null;
  levelBand: string | null;
  question: { id: string; prompt: string };
  rubric: string;
  sample: string;
  /** Câu là hội thoại đóng vai (`config.roleplay`): `sample` là kịch bản cả hội thoại. */
  rolePlay: boolean;
  /** Câu là "Thử nói tự do" với bạn ảo (`config.freechat`). */
  freeChat: FreeChatConfig | null;
  minWords: number | null;
  voiceAnswer: boolean;
  aiFeedback: boolean;
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Kịch bản cả hội thoại (mỗi dòng "A: …") từ `config.roleplay`; rỗng nếu câu không phải hội thoại đóng vai. */
function scriptOf(rp: unknown): string {
  if (!isObj(rp) || !Array.isArray(rp.turns)) return "";
  return rp.turns
    .flatMap((t) => (isObj(t) && (t.speaker === "A" || t.speaker === "B") && typeof t.text === "string" && t.text.trim() ? [`${t.speaker}: ${t.text.trim()}`] : []))
    .join("\n");
}

/**
 * Nạp và kiểm: buổi luyện của chính học viên, câu thuộc đúng đề và nằm trong phạm vi buổi, loại `essay`, khoá `languageMode`.
 * Thứ tự lỗi cố định để tầng web ánh xạ ổn định.
 */
async function loadEssayContext(userId: string, sessionId: string, questionId: string, db: PrismaClient): Promise<EssayCtx> {
  const session = await db.examPracticeSession.findUnique({
    where: { id: sessionId },
    select: {
      userId: true,
      examId: true,
      scope: true,
      exam: { select: { courseId: true, course: { select: { languageMode: true, language: true, levelBand: true } } } },
    },
  });
  if (!session) throw new PracticeFeedbackError("not_found");
  if (session.userId !== userId) throw new PracticeFeedbackError("forbidden");
  const scope = session.scope as { questionIds?: unknown } | null;
  const inScope = Array.isArray(scope?.questionIds) && (scope!.questionIds as unknown[]).includes(questionId);
  const q = inScope
    ? await db.examQuestion.findUnique({ where: { id: questionId }, select: { id: true, examId: true, type: true, prompt: true, config: true } })
    : null;
  if (!q || q.examId !== session.examId) throw new PracticeFeedbackError("not_found");
  if (q.type !== "essay") throw new PracticeFeedbackError("not_essay");
  const course = session.exam.course;
  if (!session.exam.courseId || !course?.languageMode) throw new PracticeFeedbackError("not_language_course");
  const cfg = isObj(q.config) ? q.config : {};
  const script = scriptOf(cfg.roleplay);
  return {
    userId,
    examId: session.examId,
    courseId: session.exam.courseId,
    courseLanguage: course.language,
    levelBand: course.levelBand,
    question: { id: q.id, prompt: q.prompt },
    rubric: typeof cfg.rubric === "string" ? cfg.rubric.trim() : "",
    // Hội thoại đóng vai mà giảng viên không viết bài mẫu riêng thì kịch bản chính là bài mẫu.
    sample: (typeof cfg.explanation === "string" ? cfg.explanation.trim() : "") || script,
    rolePlay: script !== "",
    // Một câu không dùng cả hai kiểu: đã có kịch bản đóng vai thì bỏ qua nói tự do (UI cũng ưu tiên đóng vai).
    freeChat: script !== "" ? null : parseFreeChat(cfg),
    minWords: typeof cfg.minWords === "number" ? cfg.minWords : null,
    voiceAnswer: cfg.voiceAnswer !== false,
    aiFeedback: cfg.aiFeedback !== false,
  };
}

// ─── Giọng nói → chữ ─────────────────────────────────────────────────────────

/** Phụ thuộc của bước chuyển giọng nói thành chữ. */
export type SttDeps = {
  openai: OpenAiSource;
  transcribe?: Transcriber;
  /**
   * Chuẩn hoá chữ Whisper trả về theo ngôn ngữ khoá, vd. tiếng Trung giản thể (Whisper hay trả chữ phồn thể dù khoá dạy giản thể).
   * Chạy trước khi đo nhịp nói và trước khi trả chữ về, nên chữ lưu, chữ so với câu mẫu và chữ đưa cho AI cùng một dạng.
   */
  normalizeText?: (text: string, language: string | null) => string;
};

/**
 * Chuyển giọng nói của học viên thành chữ bằng Whisper (có mốc từng từ để đo nhịp nói). Thứ tự bắt buộc:
 * kiểm quyền + cấu hình câu → kích thước → ví HỌC VIÊN → Whisper → ghi sổ trừ ví theo thời lượng NGAY SAU Whisper
 * (kể cả khi không có tiếng nói/quá dài: Whisper đã chạy) → mới kiểm độ dài và tiếng nói.
 * Hàm này KHÔNG lưu gì (tệp ghi âm và câu trả lời do tầng web lưu qua core-lms), chỉ trả `{ text, durationSec, metrics }`.
 */
export async function transcribePracticeVoice(
  args: { userId: string; sessionId: string; questionId: string; audio: AudioPayload },
  deps: SttDeps,
  db: PrismaClient = prisma,
): Promise<PracticeVoiceResult> {
  const { userId, sessionId, questionId, audio } = args;
  const ctx = await loadEssayContext(userId, sessionId, questionId, db);
  if (!ctx.voiceAnswer) throw new PracticeFeedbackError("voice_disabled");
  const out = await transcribeSpokenAnswer({ userId, language: ctx.courseLanguage, audio }, deps, db);
  await emitSpeechMeasured(ctx, { sessionId, questionId, source: "voice_answer", metrics: out.metrics }, db);
  return out;
}

/**
 * Hội thoại đóng vai: chuyển chữ MỘT lượt nói của học viên. Cùng thứ tự kiểm và trừ ví như `transcribePracticeVoice`, nhưng câu phải có `roleplay`,
 * KHÔNG lưu tệp ghi âm (bản ghi chỉ đi tới Whisper rồi bỏ) và ghi sự kiện `exam.practice.roleplay_turn_recorded` (chỉ id, thời lượng, số từ).
 */
export async function transcribeRolePlayTurn(
  args: { userId: string; sessionId: string; questionId: string; turnIndex: number; audio: AudioPayload },
  deps: SttDeps,
  db: PrismaClient = prisma,
): Promise<PracticeVoiceResult> {
  const { userId, sessionId, questionId, turnIndex, audio } = args;
  const ctx = await loadEssayContext(userId, sessionId, questionId, db);
  if (!ctx.rolePlay && !ctx.freeChat) throw new PracticeFeedbackError("not_essay");
  if (!ctx.voiceAnswer) throw new PracticeFeedbackError("voice_disabled");
  const out = await transcribeSpokenAnswer({ userId, language: ctx.courseLanguage, audio }, deps, db);
  await emitSpeechMeasured(ctx, { sessionId, questionId, source: "turn", turnIndex, metrics: out.metrics }, db);
  await emit(
    userId,
    ctx.courseId,
    `exam.practice.roleplay_turn_recorded:${sessionId}:${questionId}:${turnIndex}:${randomUUID().slice(0, 8)}`,
    { examId: ctx.examId, sessionId, questionId, turnIndex, durationSec: Math.round(out.durationSec), words: out.text.split(/\s+/).filter(Boolean).length },
    db,
    LearningEventType.ExamPracticeRoleplayTurnRecorded,
  );
  return out;
}

/**
 * Xem thử của GIẢNG VIÊN: cùng bước chuyển chữ nhưng không có buổi luyện. Quyền (sửa được khoá chứa đề), câu là `essay` và
 * `voiceAnswer` bật do tầng gọi kiểm trước (core-lms `getPreviewVoiceContext`); ở đây chỉ trừ ví của giảng viên rồi gọi Whisper.
 * Không lưu gì, không ghi sự kiện.
 */
export async function transcribePreviewVoice(
  args: { userId: string; language: string | null; audio: AudioPayload; allowShort?: boolean },
  deps: SttDeps,
  db: PrismaClient = prisma,
): Promise<PracticeVoiceResult> {
  return transcribeSpokenAnswer(args, deps, db);
}

/**
 * Chuyển chữ một lượt nói không gắn với đề (phòng nói với Rosie của sách thành ngữ): cùng thứ tự kiểm ví, trừ ví theo thời
 * lượng và kiểm tiếng nói như các đường trên. Không lưu gì, không ghi sự kiện (tầng gọi ghi `speaking.turn.checked`).
 */
export async function transcribeLearnerSpeech(
  args: { userId: string; language: string | null; audio: AudioPayload },
  deps: SttDeps,
  db: PrismaClient = prisma,
): Promise<PracticeVoiceResult> {
  return transcribeSpokenAnswer(args, deps, db);
}

async function transcribeSpokenAnswer(
  args: { userId: string; language: string | null; audio: AudioPayload; allowShort?: boolean },
  deps: SttDeps,
  db: PrismaClient,
): Promise<PracticeVoiceResult> {
  const { userId, language, audio } = args;
  if (audio.buffer.length > MAX_AUDIO_BYTES) {
    throw new PracticeFeedbackError("audio_too_large", { bytes: audio.buffer.length, max: MAX_AUDIO_BYTES });
  }
  if (audio.buffer.length === 0) throw new PracticeFeedbackError("no_speech");

  // Ví của người nói + trần hệ thống — kiểm TRƯỚC khi chạm Whisper.
  await assertWithinCaps(userId, db, "generator");
  // Lấy khách hàng OpenAI SAU khi kiểm ví và NGOÀI khối bắt lỗi Whisper: thiếu cấu hình AI phải báo đúng là thiếu cấu hình.
  const transcribe = deps.transcribe ?? openAiTranscriber(typeof deps.openai === "function" ? await deps.openai() : deps.openai);
  let stt: TranscribeResult;
  try {
    stt = await transcribe(audio, { language: whisperLanguage(language) });
  } catch (e) {
    throw new PracticeFeedbackError("stt_failed", { message: (e as Error).message });
  }
  await recordAiUsage(userId, SPEAKING_STT_MODEL, whisperChargeTokens(stt.durationSec), 0, db);

  if (stt.durationSec > MAX_SPEAKING_SECONDS + SPEAKING_SECONDS_TOLERANCE) {
    throw new PracticeFeedbackError("audio_too_long", { seconds: Math.round(stt.durationSec), max: MAX_SPEAKING_SECONDS });
  }
  const text = (deps.normalizeText ? deps.normalizeText(stt.text, language) : stt.text).trim();
  const metrics = measureSpeech(text, stt.words, stt.durationSec, stt.speechSegments);
  // Đọc to một câu: nói được một hai từ vẫn có kết quả để xem; chỉ không có chữ nào mới là «không nghe thấy tiếng nói».
  if (args.allowShort ? !text : metrics.silent) throw new PracticeFeedbackError("no_speech");
  return { text, durationSec: stt.durationSec, metrics };
}

// ─── Góp ý AI ────────────────────────────────────────────────────────────────

async function emit(
  userId: string,
  courseId: string,
  eventKey: string,
  payload: Record<string, unknown>,
  db: PrismaClient,
  eventType: string = LearningEventType.ExamPracticeFeedbackGenerated,
) {
  try {
    await db.learningEvent.create({
      data: { userId, courseId, eventType, eventKey, payload: payload as Prisma.InputJsonValue },
    });
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e;
  }
}

/**
 * Ghi số đo nhịp nói của một lần ghi âm (xem LearningEventType.ExamPracticeSpeechMeasured). Chỉ số liệu, không chữ. Lỗi ở đây chỉ ghi log:
 * bản ghi đã chuyển chữ xong và đã trừ ví, không được mất kết quả vì không ghi được một sự kiện.
 */
async function emitSpeechMeasured(
  ctx: { userId: string; courseId: string; examId: string; levelBand: string | null },
  e: { sessionId: string; questionId: string; source: "voice_answer" | "turn"; turnIndex?: number; metrics: SpeechMetrics },
  db: PrismaClient,
) {
  try {
    const band = bandGroupOf(ctx.levelBand);
    await emit(
      ctx.userId,
      ctx.courseId,
      `exam.practice.speech_measured:${e.source}:${e.sessionId}:${e.questionId}:${e.turnIndex ?? 0}:${randomUUID().slice(0, 8)}`,
      {
        examId: ctx.examId,
        sessionId: e.sessionId,
        questionId: e.questionId,
        source: e.source,
        ...(e.turnIndex !== undefined ? { turnIndex: e.turnIndex } : {}),
        level: fluencyLevel(e.metrics, band),
        band,
        fluencyVersion: e.metrics.fluency?.version ?? null,
        metrics: e.metrics,
      },
      db,
      LearningEventType.ExamPracticeSpeechMeasured,
    );
  } catch (err) {
    console.error("[speech] không ghi được sự kiện đo nhịp nói", err);
  }
}

/** Số lượt nói bằng mic tối đa gộp cho nhận xét một hội thoại (lượt cũ hơn của lần chơi trước không được kéo vào). */
const MAX_TURNS_FOR_FLUENCY = 20;
/** Cần ít nhất ngần này lượt nói bằng mic mới nhận xét Trôi chảy của hội thoại (ít hơn thì không đủ để nói gì về nhịp nói). */
export const MIN_MIC_TURNS_FOR_FLUENCY = 2;

/**
 * Số đo GỘP các lượt học viên nói bằng mic của một hội thoại, lấy từ sự kiện `speech_measured` kiểu `turn` (máy chủ không lưu hội thoại nên đây là nguồn duy nhất).
 * `learnerTurns` là số lượt học viên trong bản chữ hiện tại: chỉ lấy tối đa ngần ấy lượt GẦN NHẤT để lần chơi cũ (đã "Bắt đầu lại") không bị kéo vào.
 * Dưới `MIN_MIC_TURNS_FOR_FLUENCY` lượt thì null — không nhận xét Trôi chảy.
 */
export async function chatSpeechMetrics(
  userId: string,
  sessionId: string,
  questionId: string,
  learnerTurns: number | null,
  db: PrismaClient = prisma,
): Promise<SpeechMetrics | null> {
  const rows = await db.learningEvent.findMany({
    where: {
      userId,
      eventType: LearningEventType.ExamPracticeSpeechMeasured,
      eventKey: { startsWith: `exam.practice.speech_measured:turn:${sessionId}:${questionId}:` },
    },
    orderBy: { occurredAt: "desc" },
    take: Math.min(learnerTurns ?? MAX_TURNS_FOR_FLUENCY, MAX_TURNS_FOR_FLUENCY),
    select: { payload: true },
  });
  const list = rows
    .map((r) => (isObj(r.payload) ? parseSpeechMetrics(r.payload.metrics) : null))
    .filter((m): m is SpeechMetrics => m !== null && !m.silent);
  if (list.length < MIN_MIC_TURNS_FOR_FLUENCY) return null;
  return mergeSpeechMetrics(list);
}

export async function requestPracticeAnswerFeedback(
  userId: string,
  sessionId: string,
  questionId: string,
  deps: { openai: OpenAiSource },
  opts: { model?: string; /** Ngôn ngữ viết lời nhận xét (theo giao diện học viên); mặc định tiếng Anh. */ feedbackLanguage?: FeedbackLanguage } = {},
  db: PrismaClient = prisma,
): Promise<PracticeFeedbackResult> {
  const model = opts.model ?? DEFAULT_MODEL;
  const feedbackLanguage = feedbackLanguageOf(opts.feedbackLanguage);
  const ctx = await loadEssayContext(userId, sessionId, questionId, db);
  if (!ctx.aiFeedback) throw new PracticeFeedbackError("feedback_disabled");
  if ((await resolveFeedbackVariant(userId, ctx.courseId, db)).variant === "minimal") {
    throw new PracticeFeedbackError("control_group");
  }

  const answer = await db.examPracticeAnswer.findUnique({ where: { sessionId_questionId: { sessionId, questionId } } });
  const { text, viaVoice } = readAnswerText(answer?.answerJson);
  if (!answer || text === "") throw new PracticeFeedbackError("empty_answer");
  // "Thử nói tự do": cần ít nhất 2 lượt của học viên (dòng "Learner: …") mới nhận xét, kiểm cả ở máy chủ chứ không chỉ nút ở trình duyệt.
  if (ctx.freeChat && text.split(/\r?\n/).filter((l) => l.startsWith("Learner: ")).length < 2) throw new PracticeFeedbackError("empty_answer");

  // Đầu vào không đổi → bản cũ: không đòi cấu hình AI, không gọi mô hình, không trừ token.
  const hash = hashPracticeInputs({ answer: text, sample: ctx.sample, rubric: ctx.rubric, viaVoice, feedbackLanguage });
  if (answer.aiFeedbackHash === hash && isObj(answer.aiFeedback)) {
    return { reused: true, body: answer.aiFeedback as unknown as PracticeFeedbackBody };
  }

  // Ví của HỌC VIÊN — kiểm trước khi gọi mô hình, ghi sổ sau.
  await assertWithinCaps(userId, db, "generator");
  const metrics = viaVoice ? readSpeechMetrics(answer.audioMeta) : null;
  // Hội thoại (bạn ảo, đóng vai): Trôi chảy tổng hợp từ các lượt học viên nói bằng mic; lượt gõ tay không có số đo.
  const turnMetrics =
    !viaVoice && (ctx.freeChat || ctx.rolePlay)
      ? await chatSpeechMetrics(userId, sessionId, questionId, ctx.freeChat ? text.split(/\r?\n/).filter((l) => l.startsWith("Learner: ")).length : null, db)
      : null;
  const { system, user } = buildPracticePrompts({
    question: ctx.question.prompt,
    answer: text,
    sampleAnswer: ctx.sample,
    rubric: ctx.rubric,
    minWords: ctx.minWords,
    viaVoice,
    courseLanguage: ctx.courseLanguage,
    feedbackLanguage,
    levelBand: ctx.levelBand,
    rolePlay: ctx.rolePlay,
    freeChat: ctx.freeChat ? { scenario: ctx.freeChat.scenario, targets: ctx.freeChat.targets } : undefined,
  });
  const openai = typeof deps.openai === "function" ? await deps.openai() : deps.openai;
  const { data, inputTokens, outputTokens } = await callJsonModel<unknown>(openai, model, system, user, "practice_answer_feedback", PRACTICE_SCHEMA, 2000);
  await recordAiUsage(userId, model, inputTokens, outputTokens, db);

  const body = normalizePracticeFeedback(data, { answerText: text, sampleAnswer: ctx.sample, viaVoice, metrics, turnMetrics, levelBand: ctx.levelBand });
  await db.examPracticeAnswer.update({
    where: { id: answer.id },
    data: { aiFeedback: body as unknown as Prisma.InputJsonValue, aiFeedbackHash: hash, aiFeedbackAt: new Date() },
  });
  await emit(
    userId,
    ctx.courseId,
    `exam.practice.feedback_generated:${answer.id}:${hash.slice(0, 16)}`,
    {
      examId: ctx.examId,
      sessionId,
      questionId,
      viaVoice,
      errorCount: body.errors.length,
      dropped: body.dropped,
      level: body.coding.level,
      levels: body.coding.levels,
      elaboration: body.coding.elaboration,
      sourceKind: body.coding.sourceKind,
      promptVersion: PRACTICE_PROMPT_VERSION,
      feedbackLanguage,
      model,
      tokensIn: inputTokens,
      tokensOut: outputTokens,
    },
    db,
  );
  return { reused: false, body };
}

// ─── Thử nói tự do (bạn ảo là chatbot) ───────────────────────────────────────

/** Trần tổng số lượt gửi cho bạn ảo của MỘT câu trong MỘT buổi: rộng hơn `maxTurns` vì "Bắt đầu lại" cho chơi lại (lịch sử do trình duyệt giữ nên máy chủ đếm bằng sự kiện). */
export const FREECHAT_TURN_CAP_FACTOR = 3;

async function freeChatContext(userId: string, sessionId: string, questionId: string, db: PrismaClient) {
  const ctx = await loadEssayContext(userId, sessionId, questionId, db);
  if (!ctx.freeChat) throw new PracticeFeedbackError("not_essay");
  // Buổi đã kết thúc thì không gọi thêm bạn ảo (cùng điều kiện với các câu mở khác).
  const session = await db.examPracticeSession.findUnique({ where: { id: sessionId }, select: { status: true } });
  if (session?.status !== "in_progress") throw new PracticeFeedbackError("session_closed");
  // Nhóm đối chứng của thực nghiệm phản hồi (B16) không được dùng bạn ảo: đó là một can thiệp học tập, như góp ý AI của câu mở.
  if ((await resolveFeedbackVariant(userId, ctx.courseId, db)).variant === "minimal") throw new PracticeFeedbackError("control_group");
  const used = await db.learningEvent.count({
    where: { userId, eventType: LearningEventType.ExamPracticeFreechatTurn, eventKey: { startsWith: `exam.practice.freechat_turn:${sessionId}:${questionId}:` } },
  });
  if (used >= ctx.freeChat.maxTurns * FREECHAT_TURN_CAP_FACTOR) throw new PracticeFeedbackError("turn_limit");
  return { ctx, cfg: ctx.freeChat };
}

/**
 * Một lượt "Thử nói tự do" của học viên trong buổi luyện. Kiểm quyền và cấu hình câu như các hàm khác của câu mở, rồi để bạn ảo trả lời
 * (trừ ví của HỌC VIÊN) và ghi sự kiện `exam.practice.freechat_turn`. Không lưu hội thoại: trình duyệt giữ lịch sử.
 */
export async function runFreeChatTurn(
  args: { userId: string; sessionId: string; questionId: string; history: unknown; message: unknown },
  deps: { openai: OpenAiSource; model?: string },
  db: PrismaClient = prisma,
): Promise<FreeChatReply & { language: string | null }> {
  const { ctx, cfg } = await freeChatContext(args.userId, args.sessionId, args.questionId, db);
  const reply = await generateFreeChatReply(
    { userId: args.userId, cfg, language: ctx.courseLanguage, levelBand: ctx.levelBand, history: args.history, message: args.message },
    deps,
    db,
  );
  // Ghi sự kiện không phải bước quyết định: lỗi ở đây chỉ ghi log, không làm mất lời bạn ảo (token đã trừ).
  try {
    await emitFreeChatTurn(db, {
      userId: args.userId,
      courseId: ctx.courseId,
      examId: ctx.examId,
      sessionId: args.sessionId,
      questionId: args.questionId,
      reply,
      learnerChars: typeof args.message === "string" ? args.message.trim().length : 0,
      eventKey: `exam.practice.freechat_turn:${args.sessionId}:${args.questionId}:${reply.turn}:${randomUUID().slice(0, 8)}`,
    });
  } catch (e) {
    console.error("[freechat] không ghi được sự kiện", e);
  }
  // `language` để tầng web chọn giọng đọc đúng ngôn ngữ khoá cho lời bạn ảo.
  return { ...reply, language: ctx.courseLanguage };
}

/**
 * Lời mở đầu của bạn ảo + ngôn ngữ khoá, để tầng web đọc thành tiếng. Cùng điều kiện với một lượt hội thoại (buổi của chính học viên, còn mở,
 * câu có `freechat`, không phải nhóm đối chứng) nhưng KHÔNG gọi mô hình và KHÔNG trừ ví; văn bản lấy từ cấu hình câu chứ không nhận từ trình duyệt.
 */
export async function getFreeChatOpening(
  args: { userId: string; sessionId: string; questionId: string },
  db: PrismaClient = prisma,
): Promise<{ opening: string; language: string | null }> {
  const { ctx, cfg } = await freeChatContext(args.userId, args.sessionId, args.questionId, db);
  return { opening: cfg.opening, language: ctx.courseLanguage };
}

/**
 * Chữ đọc thành tiếng của MỘT mẫu câu trong `scaffold.frames` (màn chuẩn bị, docs/tieu-chi/limio-language-ban-ao-scaffolding-moc-1.md AC3). Cùng điều kiện
 * truy cập với lời mở đầu; văn bản luôn lấy từ cấu hình câu ở máy chủ, chỉ số ngoài khoảng thì `not_found`.
 */
export async function getFreeChatFrame(
  args: { userId: string; sessionId: string; questionId: string; frame: number },
  db: PrismaClient = prisma,
): Promise<{ text: string; language: string | null }> {
  const { ctx, cfg } = await freeChatContext(args.userId, args.sessionId, args.questionId, db);
  return { text: frameTextOf(cfg, args.frame), language: ctx.courseLanguage };
}

/** Chữ đọc của mẫu câu thứ `frame` của cấu hình (dùng chung cho buổi luyện và xem thử); chỉ số sai hoặc mẫu rỗng thì `not_found`. */
export function frameTextOf(cfg: { scaffold: { frames: Array<{ en: string }> } | null }, frame: number): string {
  const f = Number.isInteger(frame) ? cfg.scaffold?.frames[frame] : undefined;
  const text = f ? frameSpeechText(f.en) : "";
  if (!text) throw new PracticeFeedbackError("not_found");
  return text;
}
