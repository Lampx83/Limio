import { NextResponse } from "next/server";
import { getActiveCourses, getTicked } from "@/lib/activeCourse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Máy làm học liệu hỏi: lúc này làm những giáo trình nào, món nào của từng giáo trình. Không cần đăng nhập vì chỉ trả mã giáo trình và mã món.
 * `courses` + `itemsByCourse` là câu trả lời đầy đủ (nhiều giáo trình cùng lúc, thầy Lâm 12/12/2026). `course` + `items` là giáo trình đầu danh sách,
 * giữ cho máy chưa cập nhật toi_luot.py: máy đó chỉ làm khi khoá của nó đứng đầu, nên muốn song song thật phải cập nhật tệp ấy trên máy.
 */
export async function GET() {
  const courses = await getActiveCourses();
  const entries = await Promise.all(courses.map(async (c) => [c, await getTicked(c)] as const));
  const itemsByCourse = Object.fromEntries(entries);
  const course = courses[0] ?? "";
  return NextResponse.json({ course, items: course ? itemsByCourse[course] : [], courses, itemsByCourse }, { headers: { "Cache-Control": "no-store" } });
}
