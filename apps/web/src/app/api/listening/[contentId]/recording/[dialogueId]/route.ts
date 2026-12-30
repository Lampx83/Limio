import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getListeningRecording, getListeningRecordingContext, getListeningView, saveListeningShadowing } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";
import { storageFor } from "@/lib/storage";
import { practiceAnswerKey, practiceAnswerKeyFromAudioKey } from "@/lib/storage-keys";
import { resolveKey, streamStorageWithRange, streamWithRange } from "@/lib/storage-serve";
import { readVoiceUpload } from "@/lib/practiceVoiceUpload";
import { deleteListeningRecordings } from "@/lib/listeningRecordings";

export const runtime = "nodejs";

type Props = { params: Promise<{ contentId: string; dialogueId: string }> };
/** Lời nói riêng của học viên: không cho trình duyệt hay proxy giữ lại. */
const PRIVATE = "private, no-store";
const notFound = () => new NextResponse("not_found", { status: 404, headers: { "cache-control": PRIVATE } });

/** Lưu bản ghi shadowing (chỉ ghi âm: không chuyển thành chữ, không chấm, không trừ token). Bản mới thay bản cũ. */
export async function POST(req: Request, props: Props) {
  const { contentId, dialogueId } = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { progressId } = await getListeningRecordingContext(userId, contentId, dialogueId);
    const upload = await readVoiceUpload(req);
    if (upload instanceof NextResponse) return upload;
    const key = practiceAnswerKey(progressId, `${dialogueId}-${randomBytes(4).toString("hex")}.${upload.ext}`);
    await storageFor(key).put(key.key, upload.buffer, upload.mimeType);
    try {
      const { previousAudioKey } = await saveListeningShadowing(userId, contentId, dialogueId, { audioKey: key.key, mimeType: upload.mimeType });
      if (previousAudioKey) await deleteListeningRecordings([previousAudioKey]);
    } catch (e) {
      await deleteListeningRecordings([key.key]); // không để tệp mồ côi
      throw e;
    }
    return NextResponse.json(await getListeningView(userId, contentId));
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}

/** Nghe lại bản ghi của CHÍNH MÌNH. */
export async function GET(req: Request, props: Props) {
  const { contentId, dialogueId } = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rec = await getListeningRecording(userId, contentId, dialogueId);
  const key = rec && practiceAnswerKeyFromAudioKey(rec.audioKey);
  if (!rec || !key || !key.key.startsWith(`practice-answers/${rec.progressId}/`)) return notFound();
  const resolved = await resolveKey(key);
  if (!resolved) return notFound();
  const streamed = resolved.absPath ? await streamWithRange(resolved.absPath, rec.mimeType, req) : await streamStorageWithRange(key, rec.mimeType, req);
  if (streamed) {
    streamed.headers.set("cache-control", PRIVATE);
    return streamed;
  }
  const buf = await resolved.get();
  return new NextResponse(new Uint8Array(buf), { headers: { "content-type": rec.mimeType, "content-length": String(buf.length), "accept-ranges": "bytes", "cache-control": PRIVATE } });
}
