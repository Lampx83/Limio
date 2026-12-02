import { NextResponse } from "next/server";
import { assertUsageQuota, PlanLimitError } from "@feedbackme/core-lms";

const MB = 1024 * 1024;

/**
 * Kiểm hạn mức dung lượng của gói (`storage.mb`) khi GIẢNG VIÊN tải nội dung của mình lên.
 * Gọi ngay sau khi biết kích thước tệp, TRƯỚC khi ghi bất cứ thứ gì. Trả `null` khi được
 * phép (kể cả khi tầng gói tắt hoặc người tải không phải giảng viên); ngược lại trả sẵn
 * phản hồi 409 `plan_limit_reached`. Tệp của học viên (bài nộp, ghi âm luyện tập, ảnh
 * giám sát, ảnh đại diện) không đi qua đây.
 */
export async function assertStorageQuotaResponse(userId: string, bytes: number): Promise<NextResponse | null> {
  try {
    await assertUsageQuota({ userId }, "storage.mb", { increment: Math.max(1, Math.ceil(bytes / MB)) });
    return null;
  } catch (e) {
    if (e instanceof PlanLimitError) {
      return NextResponse.json({ error: "plan_limit_reached", details: e.details }, { status: 409 });
    }
    throw e;
  }
}
