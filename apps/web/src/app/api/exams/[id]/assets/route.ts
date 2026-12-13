import { assertStorageQuotaResponse } from "@/lib/storageQuota";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  AUDIO_MAX_BYTES,
  AUDIO_MIME_TYPES,
  createAudioAsset,
  createImageAsset,
  ExamError,
  IMAGE_MAX_BYTES,
  IMAGE_MIME_TYPES,
  listAudioTranscriptFlags,
} from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";
import { storageFor } from "@/lib/storage";
import { examAssetKey } from "@/lib/storage-keys";
import { IMAGE_EXT, sniffImageMime } from "@/lib/imageSniff";

export const runtime = "nodejs";

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "weba",
  "audio/mp4": "m4a",
};

/**
 * Upload an image or audio asset for an exam passage.
 * multipart/form-data: file=<file>, altText=<string>, transcript=<string|optional>
 * Returns { assetId, url, s3Key, kind } — caller embeds the URL into passage
 * contentJson.
 */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form_data" }, { status: 400 });
  }
  const file = form.get("file");
  const altText = form.get("altText");
  const transcript = form.get("transcript");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "validation_failed", details: "no_file" },
      { status: 400 },
    );
  }

  const isImage = (IMAGE_MIME_TYPES as readonly string[]).includes(file.type);
  const isAudio = (AUDIO_MIME_TYPES as readonly string[]).includes(file.type);
  if (!isImage && !isAudio) {
    return NextResponse.json(
      {
        error: "unsupported_media_type",
        details: { allowed: [...IMAGE_MIME_TYPES, ...AUDIO_MIME_TYPES] },
      },
      { status: 415 },
    );
  }
  const maxBytes = isImage ? IMAGE_MAX_BYTES : AUDIO_MAX_BYTES;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: "file_too_large", details: { maxBytes } },
      { status: 413 },
    );
  }
  if (typeof altText !== "string" || altText.trim().length === 0) {
    return NextResponse.json({ error: "alt_text_required" }, { status: 400 });
  }

  const examId = params.id;
  const quotaBlock = await assertStorageQuotaResponse(userId, file.size);
  if (quotaBlock) return quotaBlock;

  const buf = Buffer.from(await file.arrayBuffer());
  // Ảnh: đuôi file và content-type lấy từ byte thật, vì `file.type` chỉ là lời
  // khai của trình duyệt theo đuôi tên file (xem `imageSniff.ts`). Âm thanh vẫn
  // theo lời khai — nhận dạng container audio là việc khác, chưa làm ở đây.
  const sniffed = isImage ? sniffImageMime(buf) : null;
  if (isImage && !sniffed) {
    return NextResponse.json(
      {
        error: "unsupported_media_type",
        details: { allowed: [...IMAGE_MIME_TYPES], reason: "content_not_image" },
      },
      { status: 415 },
    );
  }
  const mime = sniffed ?? file.type;
  const ext = sniffed ? IMAGE_EXT[sniffed] : EXT_BY_MIME[file.type]!;
  const now = new Date();
  const filename = `${examId}-${now.getTime()}-${randomBytes(8).toString("hex")}.${ext}`;
  const key = examAssetKey(now, filename);
  const storage = storageFor(key);
  await storage.put(key.key, buf, mime);

  try {
    const input = {
      s3Key: filename,
      mimeType: mime,
      sizeBytes: file.size,
      altText: altText.trim(),
      ...(typeof transcript === "string" && transcript.trim().length > 0
        ? { transcript: transcript.trim() }
        : {}),
    };
    const r = isImage
      ? await createImageAsset(userId, examId, input)
      : await createAudioAsset(userId, examId, input);
    return NextResponse.json(
      {
        assetId: r.assetId,
        s3Key: filename,
        url: `/api/exam-assets/${filename}`,
        kind: isImage ? "image" : "audio",
      },
      { status: 201 },
    );
  } catch (e) {
    await storage.delete(key.key).catch(() => undefined);
    if (e instanceof ExamError) {
      const mapped = mapKnownError(e);
      if (mapped) return mapped;
    }
    throw e;
  }
}

/** Các audio của đề đã có transcript (tên tệp → có/không), cho nhãn "Có transcript" trên thẻ audio trong trình soạn. */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ transcripts: await listAudioTranscriptFlags(userId, params.id) });
  } catch (e) {
    if (e instanceof ExamError) {
      const mapped = mapKnownError(e);
      if (mapped) return mapped;
    }
    throw e;
  }
}
