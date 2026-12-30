import { createHash } from "node:crypto";
import type OpenAI from "openai";
import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, type ListeningAdviceBody, type ListeningEvidence } from "@feedbackme/shared-types";
import { DEFAULT_MODEL, assertWithinCaps, recordAiUsage } from "../aiTutor/aiTutor";
import { callJsonModel } from "../aiTutor/generators";
import { CODER_VERSION } from "../coding";
import { resolveFeedbackVariant } from "../variant";
import { LISTENING_RULES_VERSION, chooseStrategies } from "./rules";
import { ADVICE_SCHEMA, LISTENING_WRITER_VERSION, MINIMAL_ADVICE, acceptAiAdvice, buildAdvicePrompts, templateAdvice } from "./write";

const TIMEOUT_MS = 20_000;

export interface ListeningAdviceInput {
  userId: string;
  progressId: string;
  contentItemId: string;
  lessonId: string;
  courseId: string;
  topic: string;
  evidence: ListeningEvidence;
  /** Tổng số bản gợi ý được phép có cho một bài (lần đầu + các lần tạo lại). */
  maxAdvice: number;
  /** False khi người sửa khoá làm thử: vẫn có gợi ý nhưng không ghi sự kiện và không vào dữ liệu phản hồi. */
  record: boolean;
}

export type ListeningAdviceOutcome = "created" | "reused" | "limit_reached";

/**
 * Sinh gợi ý sau khi nộp phiếu Post. Quy tắc chọn chiến lược; AI chỉ viết lời và mọi trục trặc (chưa cấu hình, hết hạn mức, quá 20 giây, lời không
 * qua bước kiểm) đều rơi về câu soạn sẵn, nên sinh viên luôn nhận được gợi ý. Phiếu và kết quả form không đổi thì dùng lại bản cũ.
 */
export async function generateListeningAdvice(
  input: ListeningAdviceInput,
  ai: { openai: () => Promise<OpenAI>; model?: string; timeoutMs?: number },
  db: PrismaClient = prisma,
): Promise<ListeningAdviceOutcome> {
  const { userId, evidence } = input;
  const { variant, sectionId } = await resolveFeedbackVariant(userId, input.courseId, db);
  const inputHash = createHash("sha256")
    .update(JSON.stringify([LISTENING_RULES_VERSION, LISTENING_WRITER_VERSION, variant, input.topic, evidence]))
    .digest("hex");
  const existing = await db.listeningAdvice.findMany({ where: { progressId: input.progressId }, orderBy: { createdAt: "desc" }, select: { inputHash: true } });
  if (existing[0]?.inputHash === inputHash) return "reused";
  if (existing.length >= input.maxAdvice) return "limit_reached";

  const decision = chooseStrategies(evidence);
  let body: ListeningAdviceBody = variant === "minimal" ? MINIMAL_ADVICE : templateAdvice(decision);
  let usage: { model: string; tokensIn: number; tokensOut: number } | null = null;
  let aiAccepted = false;
  let fallbackReason: string | null = null;
  if (variant !== "minimal" && decision.strategies.length > 0) {
    const written = await writeWithAi(input, decision, ai, db);
    usage = written.usage;
    fallbackReason = written.reason;
    if (written.body) {
      body = written.body;
      aiAccepted = true;
    }
  }

  const personal = variant !== "minimal";
  const coding = {
    level: personal ? ("self_regulation" as const) : ("task" as const),
    levels: personal ? ["task", "process", "self_regulation"] : ["task"],
    elaboration: personal ? ("kh" as const) : ("kr" as const),
    sourceKind: aiAccepted ? ("hybrid" as const) : ("rule_template" as const),
  };
  const strategies = personal ? decision.strategies.map((s) => s.code) : [];
  const generationContext = {
    coderVersion: CODER_VERSION,
    kind: "listening_advice",
    templateScope: null,
    templateId: null,
    misconceptionCode: null,
    skillIds: [],
    remediationLessonIds: [],
    remediationExcludedCompleted: 0,
    variant,
    sectionId,
    contentItemId: input.contentItemId,
    lessonId: input.lessonId,
    strategies,
    rulesVersion: LISTENING_RULES_VERSION,
    writerVersion: LISTENING_WRITER_VERSION,
    fallbackReason,
    form: evidence.form,
  };

  await db.$transaction(async (tx) => {
    const delivery = input.record
      ? await tx.feedbackDelivery.create({
          data: { userId, body: [body.observation, ...body.items.map((i) => `${i.name}: ${i.text}`)].join("\n"), remediationLessonIds: [], ...coding, generationContext: generationContext as unknown as Prisma.InputJsonValue },
          select: { id: true },
        })
      : null;
    const advice = await tx.listeningAdvice.create({
      data: {
        progressId: input.progressId,
        userId,
        strategies,
        decision: decision as unknown as Prisma.InputJsonValue,
        body: body as unknown as Prisma.InputJsonValue,
        rulesVersion: LISTENING_RULES_VERSION,
        inputHash,
        model: usage?.model ?? null,
        tokensIn: usage?.tokensIn ?? 0,
        tokensOut: usage?.tokensOut ?? 0,
        ...coding,
        generationContext: generationContext as unknown as Prisma.InputJsonValue,
        feedbackDeliveryId: delivery?.id ?? null,
      },
      select: { id: true },
    });
    if (input.record) {
      await tx.learningEvent.create({
        data: {
          userId,
          courseId: input.courseId,
          eventType: LearningEventType.ListeningAdviceGenerated,
          eventKey: `listening.advice:${advice.id}`,
          payload: {
            contentItemId: input.contentItemId, lessonId: input.lessonId, progressId: input.progressId, adviceId: advice.id, strategies, rulesVersion: LISTENING_RULES_VERSION,
            sourceKind: coding.sourceKind, level: coding.level, elaboration: coding.elaboration, variant, tokensIn: usage?.tokensIn ?? 0, tokensOut: usage?.tokensOut ?? 0,
          },
        },
      });
    }
  });
  return "created";
}

type Written = { body: ListeningAdviceBody | null; usage: { model: string; tokensIn: number; tokensOut: number } | null; reason: string | null };

async function writeWithAi(
  input: ListeningAdviceInput,
  decision: ReturnType<typeof chooseStrategies>,
  ai: { openai: () => Promise<OpenAI>; model?: string; timeoutMs?: number },
  db: PrismaClient,
): Promise<Written> {
  const model = ai.model ?? DEFAULT_MODEL;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await assertWithinCaps(input.userId, db, "generator");
    const openai = await ai.openai();
    const { system, user, facts } = buildAdvicePrompts(decision, input.evidence, input.topic);
    const call = callJsonModel<unknown>(openai, model, system, user, "listening_advice", ADVICE_SCHEMA as unknown as Record<string, unknown>, 600).then(async (r) => {
      // Ghi token ở đây để lượt trả lời về trễ (đã dùng câu soạn sẵn) vẫn được tính.
      await recordAiUsage(input.userId, model, r.inputTokens, r.outputTokens, db);
      return r;
    });
    call.catch(() => {}); // hết giờ rồi mới lỗi: không để thành lỗi không ai bắt
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ai.timeoutMs ?? TIMEOUT_MS);
    });
    const r = await Promise.race([call, timeout]);
    if (!r) return { body: null, usage: null, reason: "timeout" };
    const body = acceptAiAdvice(r.data, decision, facts);
    return { body, usage: { model, tokensIn: r.inputTokens, tokensOut: r.outputTokens }, reason: body ? null : "rejected" };
  } catch (e) {
    const reason = (e as { code?: string }).code ?? (e as Error).message ?? "error";
    console.warn("[listening advice] dùng câu soạn sẵn:", reason);
    return { body: null, usage: null, reason: String(reason).slice(0, 80) };
  } finally {
    clearTimeout(timer);
  }
}
