import { NextResponse } from "next/server";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getRedis } from "@/lib/redis";
import type { Project } from "@/lib/contentProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Máy nào đang làm gì cho một dự án học liệu. Trang quy trình (trang tĩnh /read/english-idioms-xem) hỏi mỗi phút để ghi
 * «Đang làm / Đang chờ» ngay trên từng bước (thầy Lâm 10/12/2026). Dữ liệu do server dựng phim đẩy lên Redis,
 * xem docs/van-hanh/tien-do-hoc-lieu.md. Chỉ quản trị.
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id || !(await isAdmin(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]{1,64}$/.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });

  const raw = await getRedis().get(`ops:content-progress:${id}`);
  if (!raw) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const project = JSON.parse(raw) as Project;
  return NextResponse.json(
    { updatedAt: project.updatedAt, workers: project.workers ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
