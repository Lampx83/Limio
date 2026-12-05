import { prisma } from "@feedbackme/db";
import type { DbClient } from "../../auth/tokens";

/** Tên hiển thị của lớp; nhóm mặc định là "Cả khoá" khi khoá chưa chia lớp. */
export async function qrSectionLabel(section: { name: string; isDefault: boolean; courseId: string }, db: DbClient = prisma): Promise<string> {
  if (!section.isDefault) return section.name;
  const others = await db.courseSection.count({ where: { courseId: section.courseId, isDefault: false } });
  return others === 0 ? "Cả khoá" : "Chưa xếp lớp";
}
