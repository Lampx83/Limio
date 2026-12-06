import { NextResponse } from "next/server";
import { sendDueReviewReminders } from "@feedbackme/core-feedback";
import { sendTemplatedEmail } from "@feedbackme/core-lms";
import { reviewReminderMail } from "@/lib/reviewReminder";
import { SITE_URL } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hằng ngày: gửi thư nhắc ôn thẻ cho người học đã tự bật và hôm nay có thẻ đến hạn. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const signing = process.env.NEXTAUTH_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!signing) return NextResponse.json({ error: "missing_secret" }, { status: 500 });
  const res = await sendDueReviewReminders(async (r) => {
    const mail = await sendTemplatedEmail(reviewReminderMail(r, SITE_URL, signing));
    return mail.delivered || mail.loggedOnly;
  });
  return NextResponse.json({ ok: true, ...res });
}
