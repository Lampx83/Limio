import { isOpenaiOverloaded } from "@/lib/openaiResilience";
import { getOralExamTextAi } from "@/lib/oralExamEmbed";
import {
  AiTutorError,
  openAiChatCompute,
  ORAL_EXAMINER_PROMPT_VERSION,
  runOralExamTurn,
} from "@feedbackme/core-feedback";
import { isResearchLogEnabled } from "@/lib/aiCallStore";
import { requireUserId } from "@/lib/session";
import { recordAnswered, recordStatus } from "@/lib/exam-live-bus";

export const runtime = "nodejs";

/**
 * A6.3 — 1 lượt vấn đáp. Body: { message?: string, forceEnd?: boolean } (bỏ
 * trống message cho lượt đầu). forceEnd = SV chủ động bấm "Kết thúc vấn đáp"
 * (xem runOralExamTurn — trước đây không có đường nào để đóng buổi ngoài hết
 * giờ/đủ câu hỏi).
 * SSE, cùng khuôn với /api/ai/tutor:
 *   event: delta data: "<text>"
 *   event: done  data: { ended, questionsAsked }
 *   event: error data: { code, details }
 */
export async function POST(
  req: Request,
  props: { params: Promise<{ id: string; attemptId: string }> }
) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return new Response("unauthorized", { status: 401 });

  const body = (await req.json().catch(() => null)) as
    | { message?: string; forceEnd?: boolean }
    | null;
  const studentMessage = body?.message?.trim() || null;
  const forceEnd = body?.forceEnd === true;

  let ai: Awaited<ReturnType<typeof getOralExamTextAi>>;
  try {
    ai = await getOralExamTextAi({ feature: "oral_exam.turn", userId, refType: "exam_attempt", refId: params.attemptId, promptVersion: ORAL_EXAMINER_PROMPT_VERSION });
  } catch (e) {
    if ((e as Error).message === "openai_not_configured") {
      return new Response(
        JSON.stringify({ error: "openai_not_configured" }),
        { status: 503, headers: { "content-type": "application/json" } },
      );
    }
    throw e;
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      function send(event: string, data: unknown) {
        const payload = typeof data === "string" ? data : JSON.stringify(data);
        controller.enqueue(
          encoder.encode(
            `event: ${event}\ndata: ${payload.replace(/\n/g, "\ndata: ")}\n\n`,
          ),
        );
      }

      try {
        const result = await runOralExamTurn({
          attemptId: params.attemptId,
          studentUserId: userId,
          ...(isResearchLogEnabled() && { measure: { inputMode: "typed" as const } }),
          studentMessage,
          forceEnd,
          computeChat: openAiChatCompute(ai.openai),
          computeEmbed: ai.computeEmbed,
          onDelta: (delta) => send("delta", delta),
        });
        send("done", { ended: result.ended, questionsAsked: result.questionsAsked });
        // A6.5 — dashboard giám thị realtime. Best-effort, không chặn luồng
        // thi nếu Redis lỗi (đã enqueue "done" cho SV rồi).
        try {
          await recordAnswered(params.attemptId, `q${result.questionsAsked}`);
          if (result.ended) await recordStatus(params.attemptId, "submitted");
        } catch {
          // best-effort, xem comment ở trên
        }
      } catch (e) {
        if (isOpenaiOverloaded(e)) {
          send("error", { code: "openai_busy" });
        } else if (e instanceof AiTutorError) {
          send("error", { code: e.code, details: e.details });
        } else {
          send("error", { code: "unknown", details: (e as Error).message });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
