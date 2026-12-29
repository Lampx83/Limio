import { prisma } from "@feedbackme/db";
import type { DbClient } from "./tokens";

/**
 * Khoá đăng nhập một tài khoản mà không xoá gì (`User.signInLockedAt`): không đăng nhập bằng mật khẩu hay SSO, không
 * đặt lại mật khẩu được, phiên đang mở bị huỷ (apps/web `sessionLock.ts`). Mở lại = đặt cột về null.
 */
export async function isSignInLocked(userId: string, db: DbClient = prisma): Promise<boolean> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { signInLockedAt: true } });
  return !!u?.signInLockedAt;
}
