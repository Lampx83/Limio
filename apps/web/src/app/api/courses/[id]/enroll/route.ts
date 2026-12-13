import { NextResponse } from "next/server";
import { prisma } from "@feedbackme/db";
import { enrollInCourse, leaveCourse, EnrollError } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { getPaymentEnabled } from "@/lib/site-settings";

export const runtime = "nodejs";

function getBaseUrl(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : "";
}

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // `id` may be a slug (called from catalog) or a UUID — support both.
  const course = await prisma.course.findFirst({
    where: { OR: [{ slug: params.id }, { id: params.id }] },
    select: { id: true, priceCents: true, currency: true },
  });
  if (!course) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const paymentEnabled = await getPaymentEnabled();

  try {
    const result = await enrollInCourse(userId, course.id, undefined, {
      skipPaymentCheck: !paymentEnabled,
      baseUrl: getBaseUrl(req),
    });
    return NextResponse.json({ ok: true, created: result.created });
  } catch (err) {
    if (err instanceof EnrollError) {
      if (err.code === "payment_required") {
        return NextResponse.json(
          { error: "payment_required", priceCents: course.priceCents, currency: course.currency },
          { status: 402 },
        );
      }
      if (err.code === "invite_required") {
        return NextResponse.json({ error: "invite_required" }, { status: 403 });
      }
      if (err.code === "course_not_enrollable") {
        return NextResponse.json({ error: "course_not_enrollable" }, { status: 409 });
      }
      if (err.code === "course_not_found") {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
    }
    if (err instanceof EnrollError && err.code === "invalid_invite_code") {
      return NextResponse.json({ error: "invalid_invite_code" }, { status: 404 });
    }
    // Hai yêu cầu đồng thời (bấm đúp, hai nút trên cùng trang) cùng qua bước
    // "chưa ghi danh" → yêu cầu sau đụng unique (userId, courseId). Kết quả
    // mong muốn đã đạt, không phải lỗi.
    if ((err as { code?: string })?.code === "P2002") {
      return NextResponse.json({ ok: true, created: false });
    }
    console.error("[enroll] unexpected error", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

/** Học viên tự rời khoá (gỡ ghi danh). Không xoá dữ liệu: chuyển enrollment sang "dropped". */
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const course = await prisma.course.findFirst({
    where: { OR: [{ slug: params.id }, { id: params.id }] },
    select: { id: true },
  });
  if (!course) return NextResponse.json({ error: "not_found" }, { status: 404 });

  try {
    await leaveCourse(userId, course.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof EnrollError && (err.code === "not_enrolled" || err.code === "not_active")) {
      return NextResponse.json({ error: err.code }, { status: 409 });
    }
    console.error("[leave-course] unexpected error", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
