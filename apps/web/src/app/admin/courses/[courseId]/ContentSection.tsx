import { buildCourseBooks } from "@/lib/courseMaterials";
import { profileForCourse } from "@/lib/courseProfiles";
import { ItemsView, LessonsView } from "../../tien-do-hoc-lieu/CourseViews";
import { loadLessonRows, loadProfiles } from "../../tien-do-hoc-lieu/loadMaterials";

/** Nội dung của riêng khoá này: theo từng mục hoặc theo từng bài. */
export async function ContentSection({ slug, title, view, book, lessonId }: { slug: string; title: string; view: "muc" | "bai"; book: number; lessonId?: string }) {
  const profile = profileForCourse(await loadProfiles(), { slug, title });
  const rows = await loadLessonRows([profileForCourse([], { slug, title })]);
  const course = { key: profile.key, profile, books: buildCourseBooks(profile, rows) };
  return view === "muc" ? <ItemsView course={course} selected={book} lessonId={lessonId} /> : <LessonsView course={course} selected={book} />;
}
