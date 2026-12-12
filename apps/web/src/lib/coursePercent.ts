/** Phần trăm biên soạn của từng khoá, hiện thành một cột ở danh sách khoá của trang quản trị. Hàm thuần. */
import { countBook, type LessonRow } from "./courseMaterials";

export type CurriculumPercent = {
  /** mẫu tên khoá (regex) thuộc giáo trình */
  courses: string;
  /** cả giáo trình nằm trong một khoá (mỗi Book là một module) */
  wholeCourse: boolean;
  pct: number | null;
};

/** Tỷ lệ thứ đã có trên tổng thứ cần có (bài đọc, từ, tiếng đọc, bài tập, tranh, video) của các bài. */
export function lessonPercent(lessons: LessonRow[]): number | null {
  const counts = Object.values(countBook(lessons));
  const total = counts.reduce((s, c) => s + c.total, 0);
  return total ? Math.round((100 * counts.reduce((s, c) => s + c.done, 0)) / total) : null;
}

/** Giáo trình gọn trong một khoá thì lấy số của giáo trình; còn lại tính theo bài của chính khoá đó. */
export function coursePercents(courses: { id: string; slug: string }[], rows: LessonRow[], curricula: CurriculumPercent[]): Record<string, number> {
  const bySlug = new Map<string, LessonRow[]>();
  for (const r of rows) bySlug.set(r.courseSlug, [...(bySlug.get(r.courseSlug) ?? []), r]);
  const out: Record<string, number> = {};
  for (const c of courses) {
    const curriculum = curricula.find((x) => new RegExp(x.courses).test(c.slug));
    const pct = curriculum?.wholeCourse ? curriculum.pct : bySlug.has(c.slug) ? lessonPercent(bySlug.get(c.slug)!) : null;
    if (pct != null) out[c.id] = pct;
  }
  return out;
}
