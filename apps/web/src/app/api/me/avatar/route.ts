import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@feedbackme/db";
import { requireUserId } from "@/lib/session";
import { storageFor } from "@/lib/storage";
import { avatarKey, avatarKeyFromFilename } from "@/lib/storage-keys";
import { IMAGE_EXT, sniffImageMime } from "@/lib/imageSniff";

export const runtime = "nodejs";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/**
 * Best-effort delete of a previously uploaded avatar living under our
 * own /api/avatars/ namespace. Anything else (external URL, missing
 * file) is ignored.
 */
async function deletePreviousAvatar(prevUrl: string | null): Promise<void> {
  if (!prevUrl || !prevUrl.startsWith("/api/avatars/")) return;
  const filename = prevUrl.replace(/^\/api\/avatars\//, "").split("?")[0];
  if (!filename || filename.includes("/") || filename.includes("\\")) return;
  const sharded = avatarKeyFromFilename(filename);
  if (sharded) {
    await storageFor(sharded).delete(sharded.key).catch(() => undefined);
  }
}

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form_data" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "validation_failed", details: "no_file" },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { error: "validation_failed", details: "empty_file" },
      { status: 400 },
    );
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json(
      { error: "file_too_large", details: { maxBytes: MAX_AVATAR_BYTES } },
      { status: 413 },
    );
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      {
        error: "unsupported_media_type",
        details: { allowed: Array.from(ALLOWED_MIME) },
      },
      { status: 415 },
    );
  }

  // `file.type` do client khai theo đuôi tên file — một file SVG đổi tên thành
  // .png cũng được khai là image/png. Lưu theo lời khai đó thì sau này route
  // phục vụ gắn content-type sai với thân file và trình duyệt hiện ảnh vỡ. Nên
  // đuôi file + content-type lưu trữ đều lấy từ BYTE THẬT.
  const buf = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffImageMime(buf);
  if (!sniffed) {
    return NextResponse.json(
      {
        error: "unsupported_media_type",
        details: { allowed: Array.from(ALLOWED_MIME), reason: "content_not_image" },
      },
      { status: 415 },
    );
  }

  const ext = IMAGE_EXT[sniffed];
  const suffix = randomBytes(6).toString("hex");
  const filename = `${userId}-${suffix}.${ext}`;
  const key = avatarKey(userId, filename);
  await storageFor(key).put(key.key, buf, sniffed);

  const avatarUrl = `/api/avatars/${filename}`;

  // Look up previous avatar so we can clean it up after the swap.
  const before = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });
  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl },
  });
  await deletePreviousAvatar(before?.avatarUrl ?? null);

  return NextResponse.json({ ok: true, avatarUrl }, { status: 201 });
}

export async function DELETE() {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const before = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });
  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: null },
  });
  await deletePreviousAvatar(before?.avatarUrl ?? null);

  return NextResponse.json({ ok: true });
}
