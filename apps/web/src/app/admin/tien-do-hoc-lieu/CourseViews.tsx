import { loadLessonParts, loadWords, type CourseSummary } from "./loadMaterials";
import { ItemExplorer } from "./Items";
import { LessonMatrix } from "./Materials";

/** Hai cách xem nội dung của một giáo trình hay một khoá, dùng chung cho trang «Học liệu» và trang chi tiết khoá. */
export type ViewedCourse = Pick<CourseSummary, "key" | "profile" | "books">;

const EMPTY = <div className="banner-info">Chưa có bài nào trên web này.</div>;

export async function ItemsView({ course, selected, lessonId }: { course: ViewedCourse; selected: number; lessonId?: string }) {
  const book = course.books.find((b) => b.n === selected) ?? course.books[0];
  if (!book) return EMPTY;
  const words = await loadWords(book.lessons.map((l) => l.lessonId));
  const lesson = book.lessons.find((l) => l.lessonId === lessonId) ?? book.lessons.find((l) => (words.get(l.lessonId) ?? []).length > 0) ?? book.lessons[0];
  const parts = lesson ? await loadLessonParts(lesson.lessonId) : [];
  return <ItemExplorer course={course} book={book} words={words} lessonId={lesson?.lessonId} parts={parts} />;
}

export async function LessonsView({ course, selected }: { course: ViewedCourse; selected: number }) {
  const book = course.books.find((b) => b.n === selected) ?? course.books[0];
  if (!book) return EMPTY;
  const words = await loadWords(book.lessons.map((l) => l.lessonId));
  return <LessonMatrix course={course} book={book} words={words} />;
}
