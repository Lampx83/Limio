import { prisma } from "@feedbackme/db";

/**
 * Máy làm học liệu mỗi lúc chỉ làm một giáo trình (thầy Lâm 11/12/2026). Admin chọn ở trang «Học liệu»,
 * máy hỏi qua /api/ops/dang-lam trước khi nhận việc mới (scripts/content/english-idioms/toi_luot.py).
 */
export const ACTIVE_COURSE_SETTING = "content-workers:active-course";
const DEFAULT_ACTIVE_COURSE = "english-idioms";

export async function getActiveCourse(): Promise<string> {
  const row = await prisma.siteSetting.findUnique({ where: { key: ACTIVE_COURSE_SETTING } });
  return row?.value || DEFAULT_ACTIVE_COURSE;
}

export async function setActiveCourse(course: string, known: string[]): Promise<void> {
  if (!known.includes(course)) throw new Error(`không có giáo trình ${course}`);
  await prisma.siteSetting.upsert({
    where: { key: ACTIVE_COURSE_SETTING },
    update: { value: course },
    create: { key: ACTIVE_COURSE_SETTING, value: course },
  });
}
