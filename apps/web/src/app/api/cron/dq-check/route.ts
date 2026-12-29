import { NextResponse } from "next/server";
import { buildDataQualityReport } from "@feedbackme/core-lms";
import { prisma, type Prisma } from "@feedbackme/db";
import { isResearchLogEnabled, writeFailKey } from "@/lib/aiCallStore";
import { getRedis } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 55;

/** Số dòng AiCallLog ghi hỏng từ 0 giờ UTC hôm qua; null = không đọc được (khác với 0 = không hỏng dòng nào). */
async function writeErrors(now: Date): Promise<number | null> {
  try {
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const counts = await getRedis().mget(writeFailKey(day(now)), writeFailKey(day(new Date(now.getTime() - 86_400_000))));
    return counts.reduce((s, c) => s + Number(c ?? 0), 0);
  } catch {
    return null;
  }
}

/**
 * Kiểm tra sức khoẻ dữ liệu hằng ngày (docs/du-lieu-nghien-cuu.md): chỉ số gộp, không danh tính. Lưu vào
 * `DataQualityReport` cho SIM đọc. Khác các cron cũ, thiếu CRON_SECRET thì từ chối vì kết quả là số liệu nội bộ.
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected || req.headers.get("authorization") !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isResearchLogEnabled()) return NextResponse.json({ ok: true, skipped: "research_log_disabled" });
  const now = new Date();
  const report = { ...(await buildDataQualityReport(now)), writeErrors: await writeErrors(now) };
  await prisma.dataQualityReport.create({ data: { report: report as unknown as Prisma.InputJsonValue } });
  return NextResponse.json({ ok: true, report });
}
