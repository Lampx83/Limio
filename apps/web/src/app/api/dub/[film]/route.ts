import { NextResponse } from "next/server";
import { recordDubTake } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { requireUserId } from "@/lib/session";
import { mapKnownError, readJson } from "@/lib/apiHelpers";
import { findDubFilm } from "@/lib/dubFilms";

/**
 * Học viên lồng tiếng xong một lượt phim. Máy khách gọi nền và không chờ; chỉ gửi số đo, không gửi âm thanh
 * (bản ghi ở lại trong trình duyệt). Xem recordDubTake.
 */
export async function POST(req: Request, props: { params: Promise<{ film: string }> }) {
  const params = await props.params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const film = findDubFilm(params.film);
  if (!film) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const course = await prisma.course.findUnique({ where: { slug: film.courseSlug }, select: { id: true } });
  if (!course) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = (await readJson(req)) as Record<string, unknown> | null;
  try {
    await recordDubTake(userId, course.id, { ...(body ?? {}), film: film.key });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    const mapped = mapKnownError(e);
    if (mapped) return mapped;
    throw e;
  }
}
