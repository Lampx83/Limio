import { NextResponse } from "next/server";
import { TALK_PROMPT_VERSION, loadTalkRoom, talkTurn, transcribeLearnerSpeech } from "@feedbackme/core-feedback";
import { prisma } from "@feedbackme/db";
import { mapKnownError } from "@/lib/apiHelpers";
import { findBook } from "@/lib/books";
import { getOpenaiClient } from "@/lib/openaiClient";
import { mapPracticeAnswerError } from "@/lib/practiceAnswerApi";
import { VOICE_MIME_TO_EXT } from "@/lib/practiceVoiceUpload";
import { requireUserId } from "@/lib/session";
import { resolveTranscriber } from "@/lib/speechProvider";
import { findTalkRoom, talkRoomKey } from "@/lib/talkRooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Phòng nói với Rosie (packages/core-feedback/src/idiomTalk.ts).
 *   POST JSON `{ history? }`                         → lượt mở: Rosie chào và hỏi câu đầu.
 *   POST multipart `file` + `history`, `used`, `turn` → một lượt nói: chuyển chữ, Rosie đáp và chỉnh.
 * Bản ghi chỉ đi tới máy chuyển chữ rồi bỏ, không lưu. Tốn ví AI của người học. Lời nhận xét luôn bằng tiếng Anh: sách Anh–Anh.
 */
const HEADERS = { "cache-control": "private, no-store" };
/** Một lượt nói tối đa chừng một phút: vài trăm KB đến 1–2 MB. */
const MAX_BYTES = 6 * 1024 * 1024;
const STATUS: Record<string, number> = { validation_failed: 400, not_enrolled: 403, card_not_in_deck: 404, control_group: 403, analysis_empty: 502 };

type Params = { params: Promise<{ book: string; lesson: string }> };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: HEADERS });
const json = (v: unknown) => {
  if (typeof v !== "string") return undefined;
  try {
    return JSON.parse(v) as unknown;
  } catch {
    return undefined;
  }
};

export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return fail("unauthorized", 401);
  const def = findTalkRoom(params.book, params.lesson);
  const book = findBook(params.book);
  if (!def || !book) return fail("not_found", 404);
  const course = await prisma.course.findUnique({ where: { slug: book.courseSlug }, select: { id: true } });
  if (!course) return fail("not_found", 404);

  try {
    const room = await loadTalkRoom({ userId, courseId: course.id, room: talkRoomKey(def), theme: def.theme, terms: def.terms });
    const openai = () => getOpenaiClient({ feature: "idioms.talk", userId, promptVersion: TALK_PROMPT_VERSION });
    if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const body = (await req.json().catch(() => null)) as { history?: unknown } | null;
      const turn = await talkTurn(room, { history: body?.history, heard: null, feedbackLanguage: "en" }, { openai });
      return NextResponse.json({ turn }, { headers: HEADERS });
    }

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return fail("validation_failed", 400);
    if (file.size > MAX_BYTES) return fail("file_too_large", 413);
    const mimeType = file.type.split(";")[0]!.trim().toLowerCase();
    if (!VOICE_MIME_TO_EXT[mimeType]) return fail("unsupported_media_type", 415);

    const stt = (fallback?: boolean) => getOpenaiClient({ needsOpenaiKey: true, feature: "idioms.talk", userId, fallback });
    const heard = await transcribeLearnerSpeech(
      { userId, language: "en", audio: { buffer: Buffer.from(await file.arrayBuffer()), mimeType } },
      { openai: () => stt(), transcribe: await resolveTranscriber(stt, { feature: "idioms.talk", userId }) },
    );
    const turn = await talkTurn(
      room,
      { history: json(form!.get("history")), heard: heard.text, usedBefore: json(form!.get("used")), turnIndex: Number(form!.get("turn")) || 0, durationSec: heard.durationSec, feedbackLanguage: "en" },
      { openai },
    );
    return NextResponse.json({ turn }, { headers: HEADERS });
  } catch (e) {
    // So theo tên thay vì instanceof: lớp lỗi có thể khác nhau qua ranh giới bundle.
    const err = e as { name?: string; code?: string };
    if (err?.name === "IdiomTalkError" && err.code && STATUS[err.code]) return fail(err.code, STATUS[err.code]!);
    const mapped = mapPracticeAnswerError(e) ?? mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
