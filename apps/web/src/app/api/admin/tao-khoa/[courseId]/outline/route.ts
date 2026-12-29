import { NextResponse } from "next/server";
import { AiTutorError } from "@feedbackme/core-feedback";
import { isAdmin } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { getOpenaiClient } from "@/lib/openaiClient";
import { draftOutline } from "@/lib/courseFactory/draft";
import { cleanOutline } from "@/lib/courseFactory/outline";
import { getProduction, saveOutline } from "@/lib/courseFactory/production";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST `{ request?, current? }` — bước 2: AI soạn dàn bài, hoặc soạn lại theo yêu cầu. Chỉ quản trị.
 * Một lượt mất cả phút nên trả luồng NDJSON có nhịp giữ kết nối:
 * {"type":"ping"}* rồi {"type":"done","outline"} hoặc {"type":"error","error"}.
 */
export async function POST(req: Request, props: { params: Promise<{ courseId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await isAdmin(userId))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const production = await getProduction(params.courseId);
  if (!production) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (production.confirmedAt) return NextResponse.json({ error: "confirmed" }, { status: 409 });

  let openai;
  try {
    openai = await getOpenaiClient({ feature: "course_factory.outline", userId });
  } catch (e) {
    if ((e as Error).message === "openai_not_configured") {
      return NextResponse.json({ error: "openai_not_configured" }, { status: 503 });
    }
    throw e;
  }
  const body = (await readJson(req)) as { request?: unknown; current?: unknown } | null;
  const input = {
    title: production.course.title,
    brief: production.brief,
    source: production.sourceText,
    current: body?.current ? cleanOutline(body.current) : production.outline,
    request: typeof body?.request === "string" ? body.request : undefined,
  };

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      const beat = setInterval(() => send({ type: "ping" }), 8000);
      try {
        const outline = await draftOutline(userId, input, openai);
        await saveOutline(params.courseId, outline);
        send({ type: "done", outline });
      } catch (e) {
        console.error("[tao-khoa outline]", e);
        send({ type: "error", error: e instanceof AiTutorError ? e.code : "generate_failed" });
      } finally {
        clearInterval(beat);
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
