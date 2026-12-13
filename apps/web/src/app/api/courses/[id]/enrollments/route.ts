import { auth } from "@/lib/auth";
import { prisma } from "@feedbackme/db";

export async function GET(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const courseId = params.id;
    const sectionId = new URL(req.url).searchParams.get("sectionId") || undefined;
    console.log("[enrollments API] Fetching enrollments for course:", courseId, "section:", sectionId ?? "(all)");

    // First, just fetch enrollmentIds
    const enrollments = await prisma.enrollment.findMany({
      where: { courseId, ...(sectionId ? { sectionId } : {}) },
      select: {
        userId: true,
      },
    });

    console.log("[enrollments API] Found", enrollments.length, "enrollments");

    if (enrollments.length === 0) {
      return Response.json([]);
    }

    // Then fetch user details
    const userIds = enrollments.map((e) => e.userId);
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        email: true,
        displayName: true,
      },
    });

    // Combine
    const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
    const result = enrollments.map((e) => ({
      userId: e.userId,
      user: userMap[e.userId],
    }));

    return Response.json(result);
  } catch (err) {
    console.error("[enrollments API] Error:", err);
    const errorMsg = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}
