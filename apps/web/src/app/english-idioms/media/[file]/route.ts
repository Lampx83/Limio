import { NextResponse } from "next/server";
import { bookFileKey } from "@/lib/books";
import { idiomsVideoCode } from "@/lib/idiomsMedia";
import { resolveKey, streamStorageWithRange, streamWithRange } from "@/lib/storage-serve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Phim và bài hát Book 1 phát ở trang giới thiệu, ai cũng xem được, tua được (Range). Lấy đúng tệp sách lật đã đăng trong kho
 * (sách lật vẫn phải đăng nhập); chỉ những tên trong danh sách của trang giới thiệu mới mở.
 */
export async function GET(req: Request, props: { params: Promise<{ file: string }> }) {
  const params = await props.params;
  const code = idiomsVideoCode(params.file);
  const key = code ? bookFileKey("english-idioms", `videos/${code}.mp4`) : null;
  const file = key ? await resolveKey(key) : null;
  if (!key || !file) return new NextResponse("not_found", { status: 404 });
  let res = file.absPath ? await streamWithRange(file.absPath, "video/mp4", req) : await streamStorageWithRange(key, "video/mp4", req);
  if (!res) {
    const body = await file.get();
    res = new NextResponse(new Uint8Array(body), { headers: { "content-type": "video/mp4", "content-length": String(body.length) } });
  }
  if (res.status < 400) res.headers.set("cache-control", "public, max-age=3600");
  return res;
}
