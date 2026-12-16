import { prisma } from "@feedbackme/db";
import { DEFAULT_PROFILES } from "./courseProfiles";

/**
 * Máy làm học liệu làm được nhiều giáo trình cùng lúc, và chỉ làm các món admin đã tích (thầy Lâm 12/12/2026: «Cho phép làm song song
 * nhiều courses nhé», thay cho «mỗi lúc một giáo trình» ngày 11/12). Admin bấm Chạy hoặc Tạm nghỉ từng giáo trình ở trang «Học liệu»;
 * máy hỏi qua /api/ops/dang-lam trước khi nhận việc mới (scripts/content/english-idioms/toi_luot.py).
 *
 * Lưu hai khoá để máy cũ vẫn chạy: `content-workers:active-courses` (JSON, danh sách đang chạy, thứ tự bấm Chạy) là nguồn chính;
 * `content-workers:active-course` (một mã) luôn bằng giáo trình đầu danh sách, cho máy chưa cập nhật toi_luot.py chỉ biết một khoá.
 */
export const ACTIVE_COURSE_SETTING = "content-workers:active-course";
export const ACTIVE_COURSES_SETTING = "content-workers:active-courses";
const DEFAULT_ACTIVE_COURSE = "english-idioms";
/** Mỗi ô đã bấm là một dòng, để hai lần bấm liền nhau không ghi đè nhau. */
const tickKey = (course: string, item: string) => `content-workers:tick:${course}:${item}`;

function parseList(raw: string | undefined | null): string[] | null {
  if (!raw) return null;
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === "string" && x !== ""))] : null;
  } catch {
    return null;
  }
}

/** Các giáo trình máy đang làm, theo thứ tự bấm Chạy. Rỗng = admin đã cho tất cả nghỉ. Chưa chọn lần nào thì là English Idioms. */
export async function getActiveCourses(): Promise<string[]> {
  const list = await prisma.siteSetting.findUnique({ where: { key: ACTIVE_COURSES_SETTING } });
  const parsed = parseList(list?.value);
  if (parsed) return parsed;
  const single = await prisma.siteSetting.findUnique({ where: { key: ACTIVE_COURSE_SETTING } });
  return [single?.value || DEFAULT_ACTIVE_COURSE];
}

/** Giáo trình đầu danh sách: cái máy cũ (chỉ biết một khoá) được làm. Rỗng nếu không giáo trình nào chạy. */
export async function getActiveCourse(): Promise<string> {
  return (await getActiveCourses())[0] ?? "";
}

async function save(key: string, value: string): Promise<void> {
  await prisma.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

async function saveCourses(list: string[]): Promise<void> {
  await save(ACTIVE_COURSES_SETTING, JSON.stringify(list));
  await save(ACTIVE_COURSE_SETTING, list[0] ?? "");
}

/** Đặt cả danh sách đang chạy (dùng cho việc nhập cấu hình); mã lạ thì không lưu. */
export async function setActiveCourses(courses: string[], known: string[]): Promise<void> {
  const bad = courses.find((c) => !known.includes(c));
  if (bad) throw new Error(`không có giáo trình ${bad}`);
  await saveCourses([...new Set(courses)]);
}

/** Tương thích: đặt đúng một giáo trình chạy. */
export async function setActiveCourse(course: string, known: string[]): Promise<void> {
  await setActiveCourses([course], known);
}

/**
 * Admin bấm Chạy (on) hoặc Tạm nghỉ (off) cho MỘT giáo trình, không đụng các giáo trình khác. Giáo trình tạm nghỉ làm nốt việc đang dở
 * rồi thôi nhận việc mới; dữ liệu và ô tích giữ nguyên. Ghi nhật ký ai bấm, khi nào, danh sách sau khi đổi. Trả danh sách đang chạy.
 */
export async function setCourseRunning(actorUserId: string, course: string, on: boolean, known: string[]): Promise<string[]> {
  if (!known.includes(course)) throw new Error(`không có giáo trình ${course}`);
  const before = await getActiveCourses();
  const running = before.includes(course);
  if (on === running) return before;
  const after = on ? [...before, course] : before.filter((c) => c !== course);
  await saveCourses(after);
  await prisma.auditLog.create({
    data: { action: on ? "course.machines.started" : "course.machines.stopped", actorUserId, payload: { course, before, after } },
  });
  return after;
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
