import { NextResponse } from "next/server";
import { getActiveCourse, getTicked } from "@/lib/activeCourse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Máy làm học liệu hỏi: lúc này làm giáo trình nào, món nào. Không cần đăng nhập vì chỉ trả mã giáo trình và mã món. */
export async function GET() {
  const course = await getActiveCourse();
  return NextResponse.json({ course, items: await getTicked(course) }, { headers: { "Cache-Control": "no-store" } });
}
