import { NextResponse } from "next/server";
import { getOwnSentence } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { readJson } from "@/lib/apiHelpers";
import { getUiLang } from "@/lib/i18n/server";
import { publicOwnSentence } from "@/lib/ownSentencePublic";
import { postOwnSentence } from "@/lib/ownSentenceApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HEADERS = { "cache-control": "private, no-store" };

type Params = { params: Promise<{ id: string; itemId: string }> };

/** «Câu của tôi» (docs/tieu-chi/cau-cua-toi.md) — câu của CHÍNH người đăng nhập với một thẻ từ. */
export async function GET(_req: Request, props: Params) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });
  const own = await getOwnSentence(userId, params.id, params.itemId);
  return NextResponse.json({ own: own ? publicOwnSentence(params.id, params.itemId, own) : null }, { headers: HEADERS });
}

/** Gửi một câu để máy sửa và lưu. Chỉ `sentence` được nhận từ thân yêu cầu. Tốn ví AI của người học. */
export async function POST(req: Request, props: Params) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });
  const body = (await readJson(req)) as { sentence?: unknown } | null;
  const feedbackLanguage = (await getUiLang()) === "vi" ? "vi" : "en";
  return postOwnSentence({ userId, courseId: params.id, itemId: params.itemId, sentence: body?.sentence, feedbackLanguage });
}
