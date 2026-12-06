import { NextResponse } from "next/server";
import { getOwnSentence, saveOwnSentence } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";
import { getOpenaiClient } from "@/lib/openaiClient";
import { getUiLang } from "@/lib/i18n/server";
import { mapPracticeAnswerError } from "@/lib/practiceAnswerApi";
import { publicOwnSentence } from "@/lib/ownSentencePublic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HEADERS = { "cache-control": "private, no-store" };
const STATUS: Record<string, number> = { validation_failed: 400, not_enrolled: 403, card_not_in_deck: 404, control_group: 403, analysis_empty: 502 };

type Params = { params: { id: string; itemId: string } };

/** «Câu của tôi» (docs/tieu-chi/cau-cua-toi.md) — câu của CHÍNH người đăng nhập với một thẻ từ. */
export async function GET(_req: Request, { params }: Params) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });
  const own = await getOwnSentence(userId, params.id, params.itemId);
  return NextResponse.json({ own: own ? publicOwnSentence(params.id, params.itemId, own) : null }, { headers: HEADERS });
}

/** Gửi một câu để máy sửa và lưu. Chỉ `sentence` được nhận từ thân yêu cầu. Tốn ví AI của người học. */
export async function POST(req: Request, { params }: Params) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });
  const body = (await readJson(req)) as { sentence?: unknown } | null;
  try {
    const feedbackLanguage = (await getUiLang()) === "vi" ? "vi" : "en";
    const saved = await saveOwnSentence(
      { userId, courseId: params.id, itemId: params.itemId, sentence: body?.sentence, feedbackLanguage },
      { openai: () => getOpenaiClient() },
    );
    return NextResponse.json({ own: publicOwnSentence(params.id, params.itemId, saved), reused: saved.reused }, { headers: HEADERS });
  } catch (e) {
    // So theo tên thay vì instanceof: lớp lỗi có thể khác nhau qua ranh giới bundle.
    const err = e as { name?: string; code?: string };
    if (err?.name === "OwnSentenceError" && err.code && STATUS[err.code]) {
      return NextResponse.json({ error: err.code }, { status: STATUS[err.code], headers: HEADERS });
    }
    const mapped = mapPracticeAnswerError(e) ?? mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
