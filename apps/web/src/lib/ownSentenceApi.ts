import { NextResponse } from "next/server";
import { saveOwnSentence } from "@feedbackme/core-feedback";
import { mapKnownError } from "@/lib/apiHelpers";
import { getOpenaiClient } from "@/lib/openaiClient";
import { mapPracticeAnswerError } from "@/lib/practiceAnswerApi";
import { publicOwnSentence } from "@/lib/ownSentencePublic";

const HEADERS = { "cache-control": "private, no-store" };
const STATUS: Record<string, number> = { validation_failed: 400, not_enrolled: 403, card_not_in_deck: 404, control_group: 403, analysis_empty: 502 };

/**
 * Gửi một câu «Câu của tôi» cho máy sửa và lưu (docs/tieu-chi/cau-cua-toi.md). Dùng chung cho thẻ từ trong khoá và Rosie
 * trong sách lật; mỗi nơi tự chọn tiếng của lời nhận xét. Tốn ví AI của người học.
 */
export async function postOwnSentence(
  args: { userId: string; courseId: string; itemId: string; sentence: unknown; feedbackLanguage: "en" | "vi" },
): Promise<NextResponse> {
  const { userId, courseId, itemId, sentence, feedbackLanguage } = args;
  try {
    const saved = await saveOwnSentence({ userId, courseId, itemId, sentence, feedbackLanguage }, { openai: () => getOpenaiClient({ feature: "idioms.own_sentence", userId }) });
    return NextResponse.json({ own: publicOwnSentence(courseId, itemId, saved), reused: saved.reused }, { headers: HEADERS });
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
