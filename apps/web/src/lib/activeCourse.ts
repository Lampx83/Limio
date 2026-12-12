import { prisma } from "@feedbackme/db";
import { DEFAULT_PROFILES } from "./courseProfiles";

/**
 * Máy làm học liệu mỗi lúc chỉ làm một giáo trình, và chỉ làm các món admin đã tích (thầy Lâm 11/12/2026).
 * Admin chọn ở trang «Học liệu», máy hỏi qua /api/ops/dang-lam trước khi nhận việc mới
 * (scripts/content/english-idioms/toi_luot.py).
 */
export const ACTIVE_COURSE_SETTING = "content-workers:active-course";
const DEFAULT_ACTIVE_COURSE = "english-idioms";
/** Mỗi ô đã bấm là một dòng, để hai lần bấm liền nhau không ghi đè nhau. */
const tickKey = (course: string, item: string) => `content-workers:tick:${course}:${item}`;

export async function getActiveCourse(): Promise<string> {
  const row = await prisma.siteSetting.findUnique({ where: { key: ACTIVE_COURSE_SETTING } });
  return row?.value || DEFAULT_ACTIVE_COURSE;
}

async function save(key: string, value: string): Promise<void> {
  await prisma.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

export async function setActiveCourse(course: string, known: string[]): Promise<void> {
  if (!known.includes(course)) throw new Error(`không có giáo trình ${course}`);
  await save(ACTIVE_COURSE_SETTING, course);
}

/** Admin giao máy cho một giáo trình («Chạy»): đổi giáo trình đang làm và ghi nhật ký ai đổi từ đâu sang đâu. */
export async function switchActiveCourse(actorUserId: string, course: string, known: string[]): Promise<void> {
  const from = await getActiveCourse();
  await setActiveCourse(course, known);
  if (from !== course) await prisma.auditLog.create({ data: { action: "course.machines.switched", actorUserId, payload: { from, to: course } } });
}

/** Các món được tích của một giáo trình: bắt đầu từ danh sách tích sẵn, rồi theo những ô admin đã bấm. */
export async function getTicked(course: string): Promise<string[]> {
  const prefix = tickKey(course, "");
  const rows = await prisma.siteSetting.findMany({ where: { key: { startsWith: prefix } }, select: { key: true, value: true } });
  const ticked = new Set(DEFAULT_PROFILES.find((p) => p.key === course)?.plan ?? []);
  for (const row of rows) {
    if (row.value === "1") ticked.add(row.key.slice(prefix.length));
    else ticked.delete(row.key.slice(prefix.length));
  }
  return [...ticked];
}

export async function setTicked(course: string, item: string, on: boolean): Promise<void> {
  await save(tickKey(course, item), on ? "1" : "0");
}
