/**
 * Ánh xạ vai trò → không gian làm việc (thuần, không phụ thuộc Next để test được).
 *
 * `center_teacher` (giảng viên trung tâm, chỉ dạy) không có chế độ riêng để chuyển sang: người đó làm việc ở
 * không gian "Giảng viên", chỉ khác là menu và trang chủ rút gọn thành việc dạy (xem `isTeachingOnly`).
 */

// Vai "năng lực cộng thêm" — không phải một chế độ làm việc để chuyển sang, nên không bao giờ là active role.
export const CAPABILITY_ROLES = ["researcher"];

export function switchableRoles(roles: string[]): string[] {
  const base = roles.filter((r) => !CAPABILITY_ROLES.includes(r) && r !== "center_teacher");
  if (roles.includes("center_teacher") && !base.includes("instructor")) base.push("instructor");
  return base;
}

/** Chỉ dạy, không soạn: có vai trò giảng viên trung tâm mà không phải giảng viên thường hay quản trị. */
export function isTeachingOnly(roles: string[]): boolean {
  return roles.includes("center_teacher") && !roles.includes("instructor") && !roles.includes("admin");
}

/** Thứ tự chọn vai khi người dùng chưa từng chọn. */
export const ROLE_PRIORITY = ["admin", "instructor", "mentor", "learner"];

/**
 * Vai người dùng thật sự đã chọn, hoặc null nếu chưa. Cookie (thiết bị này) thắng; không có thì lấy vai lưu trong
 * tài khoản (theo người dùng qua mọi máy, mọi tên miền). Vai không còn thuộc tài khoản thì bỏ qua.
 */
export function savedRole(allRoles: string[], cookie: string | null | undefined, preferred: string | null | undefined): string | null {
  const roles = switchableRoles(allRoles);
  if (cookie && roles.includes(cookie)) return cookie;
  if (preferred && roles.includes(preferred)) return preferred;
  return null;
}

/** Vai đang dùng: vai đã chọn, chưa chọn thì theo ROLE_PRIORITY. Trước đây thiếu cookie là rơi thẳng về Instructor. */
export function resolveActiveRole(allRoles: string[], cookie: string | null | undefined, preferred: string | null | undefined): string {
  const roles = switchableRoles(allRoles);
  if (roles.length === 0) return "learner";
  return savedRole(allRoles, cookie, preferred) ?? ROLE_PRIORITY.find((r) => roles.includes(r)) ?? roles[0]!;
}
