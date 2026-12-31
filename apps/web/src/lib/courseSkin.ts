/**
 * Giao diện riêng theo khoá (docs/tieu-chi/giao-dien-khoa-xuong-o-to.md). Khoá không khai ở đây thì trang giữ nguyên.
 * CSS của từng giao diện nằm dưới `[data-course-skin="<tên>"]` (components/course/workshopSkin.css).
 */
export type CourseSkin = "workshop";

const SKINS: Record<string, CourseSkin> = { "english-for-automotive-technicians": "workshop" };

export function courseSkin(slug: string): CourseSkin | null {
  return Object.hasOwn(SKINS, slug) ? SKINS[slug]! : null;
}

/** "Tuần 4: Under the bonnet" → 4; tên không bắt đầu bằng "Tuần N" → null. */
export function weekNumber(title: string): number | null {
  const m = /^Tuần (\d{1,2})(?!\d)/.exec(title.trim().normalize("NFC"));
  return m ? Number(m[1]) : null;
}

type GaugeModule = { isHidden: boolean; lessons: ReadonlyArray<{ id: string; isHidden: boolean }> };

export type WeekGaugeData = { weeks: number; value: number; week: number; done: number; total: number };

/** Số liệu đồng hồ: mỗi tuần đã xong là một vạch, tuần dở tính theo phần bài đã xong. `lessonId` là bài học tiếp, quyết định "tuần đang học". */
export function weekGauge(modules: readonly GaugeModule[], completed: ReadonlySet<string>, lessonId: string | null): WeekGaugeData | null {
  const weeks = modules.filter((m) => !m.isHidden).map((m) => m.lessons.filter((l) => !l.isHidden));
  if (weeks.length < 2) return null;
  let value = 0, done = 0, total = 0;
  for (const ls of weeks) {
    const n = ls.filter((l) => completed.has(l.id)).length;
    done += n;
    total += ls.length;
    if (ls.length > 0) value += n / ls.length;
  }
  const at = lessonId ? weeks.findIndex((ls) => ls.some((l) => l.id === lessonId)) : -1;
  const firstOpen = weeks.findIndex((ls) => ls.some((l) => !completed.has(l.id)));
  return { weeks: weeks.length, value, week: (at >= 0 ? at : firstOpen >= 0 ? firstOpen : weeks.length - 1) + 1, done, total };
}
