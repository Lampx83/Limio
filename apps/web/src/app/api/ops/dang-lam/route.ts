import { NextResponse } from "next/server";
import { getActiveCourse } from "@/lib/activeCourse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Máy làm học liệu hỏi: lúc này làm giáo trình nào. Không cần đăng nhập vì chỉ trả mã giáo trình. */
export async function GET() {
  return NextResponse.json({ course: await getActiveCourse() }, { headers: { "Cache-Control": "no-store" } });
}
