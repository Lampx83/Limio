/**
 * Hạn mức số giáo viên của tổ chức (`org.max_instructors`, mốc 2).
 * "Giáo viên" = người có `User.organizationId` là tổ chức và vai `instructor`
 * hoặc `center_teacher` (đếm ở quota.ts). Các hàm này chỉ kiểm khi thao tác
 * làm số đếm TĂNG: đưa người đã có vai giảng dạy vào tổ chức, hoặc cấp vai
 * giảng dạy đầu tiên cho thành viên của tổ chức.
 */
import type { PrismaClient } from "@feedbackme/db";
import { RoleName } from "@feedbackme/shared-types";
import { assertUsageQuota } from "./quota";

const TEACHING_ROLES: string[] = [RoleName.Instructor, RoleName.CenterTeacher];

/** Người này đang giữ vai giảng dạy nào trong hai vai tính vào hạn mức? */
export async function hasTeachingRole(userId: string, db: PrismaClient): Promise<boolean> {
  const n = await db.userRole.count({ where: { userId, role: { name: { in: TEACHING_ROLES } } } });
  return n > 0;
}

/** Ném `PlanLimitError` nếu thêm một giáo viên nữa vào tổ chức vượt gói. */
export async function assertOrgCanAddInstructor(
  actorUserId: string,
  organizationId: string,
  db: PrismaClient,
): Promise<void> {
  await assertUsageQuota({ organizationId, userId: actorUserId }, "org.max_instructors", { increment: 1, db });
}

/** Gắn người `targetUserId` (đã có tài khoản) vào tổ chức: chỉ kiểm khi họ đã là giáo viên. */
export async function assertCanAttachUser(
  actorUserId: string,
  targetUserId: string,
  organizationId: string,
  db: PrismaClient,
): Promise<void> {
  if (await hasTeachingRole(targetUserId, db)) {
    await assertOrgCanAddInstructor(actorUserId, organizationId, db);
  }
}
