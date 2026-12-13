import { NextResponse } from "next/server";
import { canAccessProtectedMedia, canGradeCourse, enrollInCourse } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { bookFileKey, bookFileType, findBook } from "@/lib/books";
import { getPaymentEnabled } from "@/lib/site-settings";
import { resolveKey, streamStorageWithRange, streamWithRange } from "@/lib/storage-serve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOINDEX = "noindex, nofollow";
const missing = () => new NextResponse("not_found", { status: 404 });
/** Chuyển hướng bằng đường tương đối: sau proxy, tên máy nội bộ không lọt ra ngoài. */
const go = (to: string) => new NextResponse(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store", "X-Robots-Tag": NOINDEX } });

function baseUrlOf(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  return host ? `${req.headers.get("x-forwarded-proto") ?? "http"}://${host}` : "";
}

/**
 * Người đã đăng nhập mở sách của khoá mình chưa ghi danh: bấm «đọc sách» đã là ý muốn vào khoá, nên ghi danh luôn
 * (cùng đường nút ghi danh ở trang khoá: khoá miễn phí, đang mở, không cần link mời) rồi mở đúng trang sách.
 * Thầy Lâm 08/12/2026: từ landing bấm vào sách, đăng nhập xong phải quay lại đúng trang đó, không rơi sang trang khoá.
 * Khoá thu phí, chỉ nhận link mời hay chưa mở thì vẫn về trang khoá như cũ.
 */
async function enrollForBook(req: Request, userId: string, courseId: string): Promise<boolean> {
  try {
    await enrollInCourse(userId, courseId, undefined, { skipPaymentCheck: !(await getPaymentEnabled()), baseUrl: baseUrlOf(req) });
    return true;
  } catch (err) {
    // bấm đúp: yêu cầu kia đã ghi danh trước (trùng userId, courseId) — kết quả vẫn đạt
    return (err as { code?: string })?.code === "P2002";
  }
}

export async function GET(
  req: Request,
  props: { params: Promise<{ slug: string; path?: string[] }> }
) {
  const params = await props.params;
  const book = findBook(params.slug);
  if (!book) return missing();
  if (!params.path?.length) return go(`/read/${params.slug}/index.html`);
  const rel = params.path.join("/");
  const type = bookFileType(rel);
  if (!type) return missing();

  const course = await prisma.course.findUnique({ where: { slug: book.courseSlug }, select: { id: true } });
  if (!course) return missing();
  const userId = (await auth())?.user?.id ?? null;
  if (book.staffOnly) {
    // trang nội bộ của người dạy: chưa đăng nhập thì mời đăng nhập, đã đăng nhập mà không dạy khoá thì như không có trang
    if (!userId) return go(`/signin?callbackUrl=${encodeURIComponent(`/read/${params.slug}/${rel === "index.html" ? rel : "index.html"}`)}`);
    if (!(await canGradeCourse(userId, course.id))) return missing();
  } else if (!(await canAccessProtectedMedia(userId, [course.id]))) {
    if (rel !== "index.html") return new NextResponse("forbidden", { status: 403 });
    const here = `/read/${params.slug}/${rel}${new URL(req.url).search}`;
    if (!userId) return go(`/signin?callbackUrl=${encodeURIComponent(here)}`);
    // kiểm lại quyền sau khi ghi danh: ghi danh cũ đã hết hạn thì enroll không mở được sách, về trang khoá chứ không lặp
    const opened = (await enrollForBook(req, userId, course.id)) && (await canAccessProtectedMedia(userId, [course.id]));
    return go(opened ? here : `/catalog/${book.courseSlug}`);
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
  if (res.status < 400) res.headers.set("cache-control", rel === "index.html" || book.staffOnly ? "private, no-cache" : "private, max-age=3600");
  res.headers.set("x-robots-tag", NOINDEX);
  return res;
}
