import { NextResponse } from "next/server";
import { canAccessProtectedMedia } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { bookFileKey, bookFileType, findBook } from "@/lib/books";
import { resolveKey, streamStorageWithRange, streamWithRange } from "@/lib/storage-serve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOINDEX = "noindex, nofollow";
const missing = () => new NextResponse("not_found", { status: 404 });
/** Chuyển hướng bằng đường tương đối: sau proxy, tên máy nội bộ không lọt ra ngoài. */
const go = (to: string) => new NextResponse(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store", "X-Robots-Tag": NOINDEX } });

export async function GET(req: Request, { params }: { params: { slug: string; path?: string[] } }) {
  const book = findBook(params.slug);
  if (!book) return missing();
  if (!params.path?.length) return go(`/read/${params.slug}/index.html`);
  const rel = params.path.join("/");
  const type = bookFileType(rel);
  if (!type) return missing();

  const course = await prisma.course.findUnique({ where: { slug: book.courseSlug }, select: { id: true } });
  if (!course) return missing();
  const userId = (await auth())?.user?.id ?? null;
  if (!(await canAccessProtectedMedia(userId, [course.id]))) {
    if (rel !== "index.html") return new NextResponse("forbidden", { status: 403 });
    return go(userId ? `/catalog/${book.courseSlug}` : `/signin?callbackUrl=${encodeURIComponent(`/read/${params.slug}/${rel}`)}`);
  }

  const key = bookFileKey(params.slug, rel);
  const file = await resolveKey(key);
  if (!file) return missing();
  let res = file.absPath ? await streamWithRange(file.absPath, type, req) : await streamStorageWithRange(key, type, req);
  if (!res) {
    const body = await file.get();
    res = new NextResponse(new Uint8Array(body), { headers: { "content-type": type, "content-length": String(body.length) } });
  }
  // Nội dung sau đăng nhập: chỉ trình duyệt của người đó được lưu đệm; trang sách đổi bản thì thấy ngay.
  if (res.status < 400) res.headers.set("cache-control", rel === "index.html" ? "private, no-cache" : "private, max-age=3600");
  res.headers.set("x-robots-tag", NOINDEX);
  return res;
}
