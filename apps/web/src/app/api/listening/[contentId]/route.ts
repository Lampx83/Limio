import { NextResponse } from "next/server";
import { z } from "zod";
import {
  LISTENING_ADVICE_REGENERATIONS,
  checkListeningSheet,
  getListeningEvidence,
  getListeningPreEvidence,
  getListeningView,
  judgeListeningAnswer,
  openListeningTranscript,
  resetListeningTrial,
  saveListeningDraft,
  saveListeningShadowing,
  submitListeningPost,
  submitListeningPre,
} from "@feedbackme/core-lms";
import { generateListeningAdvice, generateListeningTip, updateLearnerStateForLessonObservation } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";
import { getOpenaiClient } from "@/lib/openaiClient";
import { deleteListeningRecordings } from "@/lib/listeningRecordings";

export const runtime = "nodejs";
export const maxDuration = 60;

const Part = z.enum(["form", "dictation"]);
const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pre"), checklist: z.unknown() }),
  z.object({ action: z.literal("draft"), dialogueId: z.string(), part: Part, values: z.record(z.string()) }),
  z.object({ action: z.literal("check"), dialogueId: z.string(), part: Part, values: z.record(z.string()), attempt: z.number().int().min(0), reveal: z.boolean().optional() }),
  z.object({ action: z.literal("open_transcript"), dialogueId: z.string() }),
  z.object({ action: z.literal("judge"), dialogueId: z.string(), rowId: z.string(), right: z.boolean() }),
  z.object({ action: z.literal("shadow_self"), dialogueId: z.string() }),
  z.object({ action: z.literal("post"), checklist: z.unknown() }),
  z.object({ action: z.literal("refresh_advice") }),
  z.object({ action: z.literal("reset") }),
]);

/** Nối phiếu và kết quả form (core-lms) với bộ quy tắc + AI viết lời (core-feedback). AI hỏng thì vẫn có câu soạn sẵn. */
async function writeAdvice(userId: string, contentId: string): Promise<void> {
  const ctx = await getListeningEvidence(userId, contentId);
  if (!ctx) return;
  await generateListeningAdvice(
    {
      userId,
      progressId: ctx.progressId,
      contentItemId: contentId,
      lessonId: ctx.lessonId,
      courseId: ctx.courseId,
      topic: ctx.topic,
      evidence: ctx.evidence,
      maxAdvice: 1 + LISTENING_ADVICE_REGENERATIONS,
      record: ctx.role === "learner",
    },
    { openai: () => getOpenaiClient({ feature: "listening.advice", userId }) },
  );
}

/** Mọi thao tác của bài nghe ba giai đoạn. Trả bản xem mới (đã lọc đáp án), riêng `draft` chỉ trả `ok`. */
export async function POST(req: Request, props: { params: Promise<{ contentId: string }> }) {
  const { contentId } = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Action.safeParse(await readJson(req));
  if (!parsed.success) return NextResponse.json({ error: "validation_failed", details: parsed.error.flatten() }, { status: 400 });
  const a = parsed.data;
  try {
    switch (a.action) {
      case "pre":
        await submitListeningPre(userId, contentId, a.checklist);
        try {
          const ctx = await getListeningPreEvidence(userId, contentId);
          if (ctx) await generateListeningTip({ userId, contentItemId: contentId, progressId: ctx.progressId, lessonId: ctx.lessonId, courseId: ctx.courseId, evidence: ctx.evidence, record: ctx.role === "learner" });
        } catch (e) {
          console.error("[listening] không tạo được lời nhắc sau Pre", e); // phiếu đã lưu: vẫn vào nghe được
        }
        break;
      case "draft":
        await saveListeningDraft(userId, contentId, a);
        return NextResponse.json({ ok: true });
      case "check": {
        const r = await checkListeningSheet(userId, contentId, a);
        if (r.role === "learner") {
          try {
            for (const correct of r.firstResults) await updateLearnerStateForLessonObservation(userId, r.lessonId, correct, undefined, "practice");
          } catch (e) {
            console.error("[listening] không cập nhật được mô hình người học", e);
          }
        }
        break;
      }
      case "open_transcript":
        await openListeningTranscript(userId, contentId, a.dialogueId);
        break;
      case "judge":
        await judgeListeningAnswer(userId, contentId, a);
        break;
      case "shadow_self":
        await saveListeningShadowing(userId, contentId, a.dialogueId, null);
        break;
      case "post":
        await submitListeningPost(userId, contentId, a.checklist);
        await writeAdvice(userId, contentId);
        break;
      case "refresh_advice":
        await writeAdvice(userId, contentId);
        break;
      case "reset":
        await deleteListeningRecordings((await resetListeningTrial(userId, contentId)).audioKeys);
        break;
    }
    return NextResponse.json(await getListeningView(userId, contentId));
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
