import { NextResponse } from "next/server";
import { sendPlanExpiryReminders } from "@feedbackme/core-lms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily: email nhắc gói tài khoản sắp hết hạn (14 và 3 ngày trước). Best-effort;
 * chống gửi lặp bằng sự kiện `plan.subscription.reminder_sent`.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET;
  if (expected && auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const res = await sendPlanExpiryReminders();
  return NextResponse.json({ ok: true, ...res });
}
