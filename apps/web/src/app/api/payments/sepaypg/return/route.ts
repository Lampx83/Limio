import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/seo";
import { BUNDLE_PAID_PATH } from "@/lib/paymentReturn";
import { prisma } from "@feedbackme/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Trang người mua quay về từ cổng SePay (docs/tieu-chi/thanh-toan-sepay-pg.md, AC4). CHỈ chuyển hướng: không bao giờ đổi
 * đơn hay cấp quyền ở đây — quyền học chỉ do IPN cấp. Chỉ chủ đơn mới biết mã đơn (UUID), và không lộ gì ngoài địa chỉ chuyển tới.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const to = (path: string) => NextResponse.redirect(absoluteUrl(path));
  const status = url.searchParams.get("status");

  // Đơn token AI (docs/tieu-chi/mua-token-ai-sepay.md, AC3): token chỉ do IPN cộng, ở đây chỉ chuyển về trang ví.
  const tokenOrderId = url.searchParams.get("tokenOrder");
  if (tokenOrderId !== null) {
    if (!/^[0-9a-f-]{36}$/i.test(tokenOrderId)) return to("/");
    const tokenOrder = await prisma.aiTokenOrder.findFirst({
      where: { id: tokenOrderId, provider: "sepay_pg" },
      select: { id: true },
    });
    if (!tokenOrder) return to("/");
    return to(status === "success" ? "/me/ai-tokens?paid=1" : "/me/ai-tokens?cancelled=1");
  }

  const orderId = url.searchParams.get("order") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return to("/");

  const order = await prisma.order.findFirst({
    where: { id: orderId, provider: "sepay_pg" },
    select: { planPriceId: true, course: { select: { slug: true } }, bundle: { select: { slug: true } } },
  });
  if (!order) return to("/");

  if (order.planPriceId) return to(status === "success" ? "/me/goi?paid=1" : "/me/goi?cancelled=1");
  if (order.bundle) {
    return status === "success" ? to(BUNDLE_PAID_PATH) : to(`/combo/${encodeURIComponent(order.bundle.slug)}?cancelled=1`);
  }
  if (!order.course) return to("/");
  const slug = encodeURIComponent(order.course.slug);
  return status === "success" ? to(`/learn/${slug}?paid=1`) : to(`/catalog/${slug}?cancelled=1`);
}
