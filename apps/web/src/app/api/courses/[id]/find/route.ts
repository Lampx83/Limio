import { NextResponse } from "next/server";
import { canEditCourse, isUserEnrolled } from "@feedbackme/core-lms";
import { findHeadings } from "@/lib/courseFind";
import { courseHeadings } from "@/lib/courseFindData";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";

/** Tìm mục trong các bài của khoá (người học đã ghi danh hoặc người sửa khoá). */
export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await isUserEnrolled(userId, params.id)) && !(await canEditCourse(userId, params.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const query = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 100);
  return NextResponse.json({ results: findHeadings(await courseHeadings(params.id), query) });
}
