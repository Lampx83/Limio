import path from "node:path";
import { NextResponse } from "next/server";
import { courseCoverKeyFromFilename } from "@/lib/storage-keys";
import { THUMB_WIDTHS, getImageThumb, type ThumbWidth } from "@/lib/imageVariants";
import { isSafeFilename, resolveKey } from "@/lib/storage-serve";

export const runtime = "nodejs";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/**
 * Public read của ảnh bìa khoá — hiện ở banner trang khoá, danh mục và thư viện (cả khách chưa đăng nhập), nên không gate
 * auth (giống /api/org-logos). Tên tệp mang hậu tố ngẫu nhiên nên vẫn là capability URL.
 *
 * `?w=480|960` trả bản WebP thu nhỏ (sinh ở lần xem đầu rồi lưu cạnh ảnh gốc); không thu được thì trả ảnh gốc.
 */
export async function GET(req: Request, props: { params: Promise<{ file: string }> }) {
  const params = await props.params;
  const file = params.file;
  if (!isSafeFilename(file)) {
    return new NextResponse("forbidden", { status: 403 });
  }

  const w = Number(new URL(req.url).searchParams.get("w"));
  if (THUMB_WIDTHS.includes(w as ThumbWidth)) {
    const thumb = await getImageThumb(file, w as ThumbWidth, courseCoverKeyFromFilename);
    if (thumb) {
      return new NextResponse(new Uint8Array(thumb), {
        headers: {
          "content-type": "image/webp",
          "content-length": String(thumb.length),
          "cache-control": "public, max-age=604800, immutable",
        },
      });
    }
  }

  const resolved = await resolveKey(courseCoverKeyFromFilename(file));
  if (!resolved) return new NextResponse("not_found", { status: 404 });

  const buf = await resolved.get();
  const ext = path.extname(file).toLowerCase();
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "content-length": String(buf.length),
      "cache-control": "public, max-age=604800, immutable",
    },
  });
}
