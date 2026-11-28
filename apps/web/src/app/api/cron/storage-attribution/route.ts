import { NextResponse } from "next/server";
import { attributeStoredFiles } from "@feedbackme/core-lms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Gán lại tệp đã lưu cho chủ khoá / người tạo đề (xem core-lms/src/storage/attribution.ts),
 * để dung lượng của gói tính đúng người. Chỉ cập nhật việc gán chủ trong sổ
 * dung lượng (`billedUserId`), không đụng tệp thật; chạy lại nhiều lần vẫn an toàn.
 *
 * Bắt buộc có CRON_SECRET (thiếu bí mật là lỗi, không phải "cho qua").
 */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected || req.headers.get("authorization") !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Dừng bắt đầu dòng mới sau ~40 s: curl ở sidecar cron (docker/cron/run.sh)
  // chờ tối đa 55 s. Dòng chưa xét đi trước ở lượt sau.
  const result = await attributeStoredFiles({ limit: 5000, budgetMs: 40_000 });
  console.log("[storage-attribution]", JSON.stringify(result));
  return NextResponse.json({ ok: true, ...result });
}
