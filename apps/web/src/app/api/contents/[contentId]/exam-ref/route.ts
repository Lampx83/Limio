import { NextResponse } from "next/server";
import { getExamRefBlockInfo } from "@feedbackme/core-lms";
import { requireUserId } from "@/lib/session";
import { mapKnownError } from "@/lib/apiHelpers";

export const runtime = "nodejs";

/** Tóm tắt khối "Đề thi" (tên đề, trạng thái, công tắc) cho hàng khối trong trang soạn bài. Chỉ người sửa được khoá chứa bài. */
export async function GET(_req: Request, props: { params: Promise<{ contentId: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await getExamRefBlockInfo(userId, params.contentId));
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
