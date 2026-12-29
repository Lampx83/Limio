import { NextResponse } from "next/server";
import { readAloudExample } from "@feedbackme/core-feedback";
import { requireUserId } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";
import { getOpenaiClient } from "@/lib/openaiClient";
import { resolveTranscriber } from "@/lib/speechProvider";
import { mapPracticeAnswerError } from "@/lib/practiceAnswerApi";
import { readVoiceUpload } from "@/lib/practiceVoiceUpload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Một câu ví dụ đọc không quá 20 giây: vài trăm KB. */
const MAX_BYTES = 3 * 1024 * 1024;
const HEADERS = { "cache-control": "private, no-store" };

/**
 * Đọc to câu ví dụ của một thẻ từ: multipart `file`. Bản ghi chỉ đi tới máy chuyển chữ rồi bỏ, không lưu. Tốn ví AI của người học
 * như các đường nói bằng mic khác.
 */
export async function POST(
  req: Request,
  props: { params: Promise<{ contentId: string; itemId: string }> }
) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: HEADERS });
  try {
    const upload = await readVoiceUpload(req);
    if (upload instanceof NextResponse) return upload;
    const { buffer, mimeType } = upload;
    if (buffer.length > MAX_BYTES) return NextResponse.json({ error: "file_too_large", details: { maxBytes: MAX_BYTES } }, { status: 413, headers: HEADERS });
    const result = await readAloudExample(
      { userId, contentItemId: params.contentId, itemId: params.itemId, audio: { buffer, mimeType } },
      { openai: () => getOpenaiClient({ needsOpenaiKey: true, feature: "practice.read_aloud", userId }), transcribe: await resolveTranscriber((fallback) => getOpenaiClient({ needsOpenaiKey: true, feature: "practice.read_aloud", userId, fallback }), { feature: "practice.read_aloud", userId }) },
    );
    return NextResponse.json(result, { headers: HEADERS });
  } catch (e) {
    const mapped = mapPracticeAnswerError(e) ?? mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
