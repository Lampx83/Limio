import { cookies } from "next/headers";
import { CAPABILITY_ROLES, switchableRoles, isTeachingOnly } from "./roleWorkspace";

export const ACTIVE_ROLE_COOKIE = "fbm-active-role";

// Priority order when no saved preference exists
const ROLE_PRIORITY = ["admin", "instructor", "mentor", "learner"];

export { CAPABILITY_ROLES, switchableRoles, isTeachingOnly };

export async function getActiveRole(allRoles: string[]): Promise<string> {
  const roles = switchableRoles(allRoles);
  if (roles.length === 0) return "learner";
  const saved = (await cookies()).get(ACTIVE_ROLE_COOKIE)?.value;
  if (saved && roles.includes(saved)) return saved;
  return ROLE_PRIORITY.find((r) => roles.includes(r)) ?? roles[0]!;
}

export const ROLE_DEFAULT_PATH: Record<string, string> = {
  admin: "/admin/dashboard",
  instructor: "/instructor/dashboard",
  mentor: "/me/dashboard",
  learner: "/me/dashboard",
};
