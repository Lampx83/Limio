import { assertStorageQuotaResponse } from "@/lib/storageQuota";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/session";
import { storageFor } from "@/lib/storage";
import { whiteboardPageKey } from "@/lib/storage-keys";
import { IMAGE_EXT, sniffImageMime } from "@/lib/imageSniff";

export const runtime = "nodejs";

// Ảnh nền 1 trang whiteboard (chế độ annotate tài liệu) — chỉ ảnh, vì PDF
// được rasterize thành ảnh ngay trên client (pdfjs-dist, xem PdfViewer.tsx)
// rồi upload từng trang qua endpoint này. Cùng convention với lesson-media.
const MAX_IMG_MB = 10;
const MAX_IMG_BYTES = MAX_IMG_MB * 1024 * 1024;

const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function POST(req: Request) {
  const userId = await requireFeature("teaching_tools.access");
  if (!userId) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form_data" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "validation_failed", details: "no_file" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "validation_failed", details: "empty_file" }, { status: 400 });
  }
  if (file.size > MAX_IMG_BYTES) {
    return NextResponse.json(
      { error: "file_too_large", details: { maxBytes: MAX_IMG_BYTES } },
      { status: 413 },
    );
  }
  // `file.type` do trình duyệt khai theo đuôi tên file, không theo nội dung.
  // Đuôi file lưu trữ và content-type phải lấy từ byte thật, nếu không route
  // phục vụ sẽ gắn content-type lệch với nội dung (xem `imageSniff.ts`).
  const quotaBlock = await assertStorageQuotaResponse(userId, file.size);
  if (quotaBlock) return quotaBlock;

  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffImageMime(buf);
  if (!mime) {
    return NextResponse.json(
      {
        error: "unsupported_media_type",
        details: { allowed: Object.keys(ALLOWED_MIME), reason: "content_not_image" },
      },
      { status: 415 },
    );
  }
  const ext = IMAGE_EXT[mime];

  const now = new Date();
  const suffix = randomBytes(8).toString("hex");
  const filename = `${userId}-${now.getTime()}-${suffix}.${ext}`;
  const key = whiteboardPageKey(now, filename);
  await storageFor(key).put(key.key, buf, mime);

  return NextResponse.json(
    {
      ok: true,
      url: `/api/whiteboard-media/${filename}`,
      filename,
      sizeBytes: file.size,
    },
    { status: 201 },
  );
}
