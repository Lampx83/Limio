import { cookies } from "next/headers";
import { auth } from "./auth";
import { CAPABILITY_ROLES, ROLE_PRIORITY, resolveActiveRole, savedRole, switchableRoles, isTeachingOnly } from "./roleWorkspace";

export const ACTIVE_ROLE_COOKIE = "fbm-active-role";

export { CAPABILITY_ROLES, ROLE_PRIORITY, switchableRoles, isTeachingOnly };

/**
 * Vai đang dùng. Cookie chỉ nằm trên một trình duyệt, 30 ngày; vai cũng lưu trong tài khoản (`User.preferredRole`) để máy mới,
 * cửa sổ ẩn danh, hay tên miền khác không đẩy người dùng về Instructor. Chỉ hỏi phiên khi cookie không dùng được.
 */
async function preferredFromAccount(): Promise<string | null> {
  try {
    return (await auth())?.user?.preferredRole ?? null;
  } catch {
    return null;
  }
}

/** Vai người dùng thật sự đã chọn (cookie hoặc tài khoản), null nếu chưa chọn bao giờ. */
export async function getSavedRole(allRoles: string[]): Promise<string | null> {
  const cookie = (await cookies()).get(ACTIVE_ROLE_COOKIE)?.value;
  if (savedRole(allRoles, cookie, null)) return cookie!;
  return savedRole(allRoles, cookie, await preferredFromAccount());
}

export async function getActiveRole(allRoles: string[]): Promise<string> {
  const cookie = (await cookies()).get(ACTIVE_ROLE_COOKIE)?.value;
  if (savedRole(allRoles, cookie, null)) return cookie!;
  return resolveActiveRole(allRoles, cookie, await preferredFromAccount());
}

export const ROLE_DEFAULT_PATH: Record<string, string> = {
  admin: "/admin/dashboard",
  instructor: "/instructor/dashboard",
  mentor: "/me/dashboard",
  learner: "/me/dashboard",
};
