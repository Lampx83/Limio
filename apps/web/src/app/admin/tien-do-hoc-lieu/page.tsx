import { redirect } from "next/navigation";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { buildBooks, familyOf, statsFor } from "@/lib/contentProgress";
import { isCourseKey } from "@/lib/courseMaterials";
import AdminSectionTabs from "../_components/AdminSectionTabs";
import { loadIdiomFlow, loadLessonRows, loadWords, summarizeCourses } from "./loadMaterials";
import { BooksTable, CoursePicker, IdiomBrowser, LessonMatrix, OverallBox, ViewTabs, type View } from "./Materials";
import { Detail, Dot, loadProjects, Overview, WorkerBoard, withIdiomContent } from "./Pipeline";

export const dynamic = "force-dynamic";
export const metadata = { title: "Học liệu" };

/**
 * Một trang cho cả bốn giáo trình, cùng một khuôn (thầy Lâm 11/12/2026): chọn giáo trình → tổng tiến độ → từng bài đã có gì.
 * Số «đã có trên web» đếm thẳng từ database; phần «máy chủ đang làm» do máy làm học liệu tự báo.
 * Xem docs/van-hanh/tien-do-hoc-lieu.md.
 */
export default async function AdminCourseMaterialsPage({ searchParams }: { searchParams: { khoa?: string; xem?: string; b?: string; book?: string } }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/tien-do-hoc-lieu");
  if (!(await isAdmin(userId))) redirect("/");

  const [raw, rows, idiomFlow] = await Promise.all([loadProjects(), loadLessonRows(), loadIdiomFlow()]);
  const courses = summarizeCourses(rows, idiomFlow, raw);

  // đường dẫn cũ chỉ có ?book=english-idioms-1
  const fromBook = searchParams.book?.replace(/-\d+$/, "");
  const key = isCourseKey(searchParams.khoa) ? searchParams.khoa : isCourseKey(fromBook) ? fromBook : "english-idioms";
  const course = courses.find((c) => c.key === key)!;
  const view: View = searchParams.xem === "bai" ? "bai" : "tong";

  return (
    <main className="space-y-6">
      <AdminSectionTabs section="content" />
      <div>
        <h1 className="text-h1">Học liệu</h1>
        <p className="text-caption">Chọn giáo trình để xem đã làm được bao nhiêu và từng bài đang có gì.</p>
      </div>
      <CoursePicker courses={courses} selected={key} view={view} />
      <ViewTabs course={key} view={view} />
      {view === "tong" ? (
        <>
          <OverallBox title={course.title} overall={course.overall} />
          <BooksTable course={course} />
          <Machines projects={raw.filter((p) => familyOf(p).id === key)} selected={searchParams.book} />
        </>
      ) : key === "english-idioms" ? (
        <IdiomBrowser book={Number(searchParams.b) || undefined} />
      ) : (
        <Lessons course={course} selected={Number(searchParams.b)} />
      )}
    </main>
  );
}

async function Lessons({ course, selected }: { course: ReturnType<typeof summarizeCourses>[number]; selected: number }) {
  const book = course.books.find((b) => b.n === selected) ?? course.books[0];
  if (!book) return <div className="banner-info">Giáo trình này chưa có bài nào trên web này.</div>;
  const words = await loadWords(book.lessons.map((l) => l.lessonId));
  return <LessonMatrix course={course} book={book} words={words} />;
}

/** Việc các máy làm học liệu đang chạy cho giáo trình này. */
async function Machines({ projects: raw, selected }: { projects: Awaited<ReturnType<typeof loadProjects>>; selected?: string }) {
  if (!raw.length) return <p className="banner-info">Chưa có máy nào báo tiến độ sản xuất cho giáo trình này.</p>;
  // Bảng «từng phim» của English Idioms thêm ba hàng chữ/audio/ảnh đọc từ bài trên web, trước khi gom Book để bảng theo Book cũng đếm.
  const projects = await Promise.all(
    raw.map(async (p) => (p.id === "english-idioms" && p.groups ? { ...p, groups: await Promise.all(p.groups.map((g) => (g.id === "phim" ? withIdiomContent(g) : g))) } : p)),
  );
  const families = buildBooks(projects).families.filter((f) => f.books.length > 0);
  const books = families.flatMap((f) => f.books);
  const book = books.find((b) => b.key === selected) ?? books[0];

  return (
    <section className="space-y-4" aria-labelledby="may-chu">
      <div>
        <h2 id="may-chu" className="text-h2">
          Máy chủ đang làm
        </h2>
        <p className="text-caption">
          Do các máy làm học liệu tự báo. <Dot s="done" /> xong &nbsp; <Dot s="partial" /> đang làm &nbsp; <Dot s="todo" /> chưa làm &nbsp; <Dot s="na" /> không áp dụng.
        </p>
      </div>
      {projects
        .filter((p) => p.workers?.length)
        .map((p) => (
          <WorkerBoard key={p.id} project={p} />
        ))}
      {books.length > 0 && <Overview families={families} selected={book?.key} />}
      {book && (
        <Detail heading={`${book.family.title} · ${book.label}`} project={book.project} groups={book.groups} progress={book.progress} stats={statsFor(book)} pct={book.pct} />
      )}
    </section>
  );
}
