import { NextResponse } from "next/server";
import { finalizeDueQr } from "@feedbackme/core-lms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mỗi phút: chốt các lượt điểm danh QR quá giờ và đóng phiên đã hết việc (docker/cron/crontab). */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const expected = process.env.CRON_SECRET;
  if (expected && auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await finalizeDueQr({})) });
}
