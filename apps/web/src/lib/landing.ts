import { RoleName } from "@feedbackme/shared-types";
import { switchableRoles } from "./roleWorkspace";

const ROLE_LANDING: Record<string, string> = {
  admin: "/admin/dashboard",
  instructor: "/instructor/dashboard",
  mentor: "/me/dashboard",
  learner: "/me/dashboard",
};

/**
 * Trang đích mặc định sau đăng nhập. Một nguồn duy nhất cho cả trang chủ
 * (`app/page.tsx`, redirect phía server) và form đăng nhập (đi thẳng, bỏ một
 * vòng qua "/" rồi mới bị redirect). Ưu tiên Instructor (đa số task hằng ngày
 * là dạy học); Admin chỉ là landing khi user thuần admin — admin kiêm
 * instructor vào /instructor/dashboard và tự nav sang /admin/dashboard khi cần.
 * Cookie active-role chưa có lúc vừa đăng nhập, nên vai đã chọn lấy từ tài khoản (`preferred`).
 */
export function landingPathForRoles(roles: readonly string[], preferred?: string | null): string {
  // Vai người dùng đã chọn (lưu trong tài khoản) thắng thứ tự mặc định: chọn Learner thì đăng nhập vào trang học viên.
  if (preferred && switchableRoles([...roles]).includes(preferred)) return ROLE_LANDING[preferred] ?? "/me/dashboard";
  if (roles.includes(RoleName.Instructor)) return "/instructor/dashboard";
  if (roles.includes(RoleName.Admin)) return "/admin/dashboard";
  return "/me/dashboard";
}
