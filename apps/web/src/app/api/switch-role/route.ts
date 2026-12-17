import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@feedbackme/db";
import { ACTIVE_ROLE_COOKIE } from "@/lib/active-role";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const role = typeof body?.role === "string" ? body.role : null;
  const userRoles = session.user.roles ?? [];

  if (!role || !userRoles.includes(role)) {
    return NextResponse.json({ error: "Role not allowed" }, { status: 403 });
  }

  // Lưu vào tài khoản để máy mới / hết cookie vẫn nhớ. Lưu hỏng không được chặn việc đổi vai (cookie vẫn đủ cho thiết bị này).
  await prisma.user.update({ where: { id: session.user.id }, data: { preferredRole: role } }).catch((e) => {
    console.error("switch-role: không lưu được preferredRole", e);
  });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACTIVE_ROLE_COOKIE, role, {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
