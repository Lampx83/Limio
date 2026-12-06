import { NextResponse } from "next/server";
import { disableReviewReminderByToken } from "@feedbackme/core-feedback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/unsubscribe/review — nút "Tắt thư nhắc ôn" trên trang mở từ thư. Không cần đăng nhập: mã trong đường dẫn là
 * quyền. Chỉ nhận POST, vì bộ quét liên kết của hộp thư tự mở mọi đường GET.
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const e = String(form?.get("e") ?? "");
  const t = String(form?.get("t") ?? "");
  const ok = await disableReviewReminderByToken(e, t, process.env.NEXTAUTH_SECRET ?? "");
  if (!ok) return NextResponse.json({ error: "invalid_link" }, { status: 403 });
  // Location tương đối: sau reverse proxy, req.url là địa chỉ nội bộ của container.
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return new Response(null, { status: 303, headers: { location: `${base}/unsubscribe/review?${new URLSearchParams({ e, t })}` } });
}
