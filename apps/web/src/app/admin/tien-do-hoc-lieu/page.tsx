import { redirect } from "next/navigation";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getActiveCourse, getTicked } from "@/lib/activeCourse";
import { buildBooks, statsFor } from "@/lib/contentProgress";
import AdminSectionTabs from "../_components/AdminSectionTabs";
import { ActiveNote } from "./ActiveCourse";
import { courseOfProject, loadFlows, loadLessonParts, loadLessonRows, loadProfiles, loadWords, summarizeCourses, type CourseSummary } from "./loadMaterials";
import { ItemExplorer } from "./Items";
import { BooksTable, CoursePicker, browserSrc, ItemBrowser, LessonMatrix, OverallBox, ViewTabs, type View } from "./Materials";
import { Detail, Dot, loadProjects, Overview, WorkerBoard, withIdiomContent } from "./Pipeline";
import { PlanTable } from "./PlanTable";
import { ProcessFlow } from "./ProcessFlow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Học liệu" };

/**
 * Một trang cho mọi giáo trình, cùng một khuôn (thầy Lâm 11/12/2026): chọn giáo trình → quy trình sinh học liệu
 * đang chạy đến đâu → từng bài đã có gì. Giáo trình khai bằng dữ liệu (`@/lib/courseProfiles`), trang không viết riêng cho giáo trình nào.
 * Xem docs/van-hanh/tien-do-hoc-lieu.md.
 */
export default async function AdminCourseMaterialsPage({ searchParams }: { searchParams: { khoa?: string; xem?: string; b?: string; l?: string; book?: string } }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/tien-do-hoc-lieu");
  if (!(await isAdmin(userId))) redirect("/");

  const [projects, profiles, active] = await Promise.all([loadProjects(), loadProfiles(), getActiveCourse()]);
  const [rows, flows] = await Promise.all([loadLessonRows(profiles), loadFlows(profiles)]);
  const courses = summarizeCourses(profiles, rows, flows, projects, Date.now());

  // đường dẫn cũ chỉ có ?book=english-idioms-1
  const wanted = [searchParams.khoa, searchParams.book?.replace(/-\d+$/, ""), active];
  const course = wanted.map((k) => courses.find((c) => c.key === k)).find(Boolean) ?? courses[0]!;
  // giáo trình có trang riêng (tệp tĩnh) thì «mỗi mục» và «mỗi bài» là cùng một trang
  const view: View = searchParams.xem === "muc" ? (course.profile.browser ? "bai" : "muc") : searchParams.xem === "bai" ? "bai" : "tong";

  if (searchParams.xem === "chon") {
    const ticked = new Map(await Promise.all(courses.map(async (c) => [c.key, await getTicked(c.key)] as const)));
    return (
      <main className="space-y-6">
        <AdminSectionTabs section="content" />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-h1">Học liệu</h1>
          <a href="?" className="link text-sm">
            Xem tiến độ từng giáo trình
          </a>
        </div>
        <ActiveNote courses={courses} active={active} />
        <PlanTable courses={courses} active={active} ticked={ticked} />
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <AdminSectionTabs section="content" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-h1">Học liệu</h1>
        <a href="?xem=chon" className="link text-sm font-semibold">
          Chọn việc cho máy (bảng tích)
        </a>
      </div>
      <CoursePicker courses={courses} selected={course.key} view={view} active={active} />
      <ActiveNote courses={courses} active={active} />
      <ViewTabs
        course={course}
        view={view}
        trailing={
          view === "bai" && course.profile.browser ? (
            <a href={browserSrc(course, Number(searchParams.b) || undefined)} target="_blank" rel="noopener" className="link text-sm">
              Mở toàn màn hình
            </a>
          ) : undefined
        }
      />
      {view === "tong" ? (
        <>
          <OverallBox title={course.title} overall={course.overall} />
          <ProcessFlow course={course} busyWith={course.key === active ? undefined : (courses.find((c) => c.key === active)?.title ?? active)} />
          <BooksTable course={course} />
          <Machines projects={projects.filter((p) => courseOfProject(p) === course.key)} selected={searchParams.book} />
        </>
      ) : view === "muc" ? (
        <Items course={course} selected={Number(searchParams.b)} lessonId={searchParams.l} />
      ) : course.profile.browser ? (
        <ItemBrowser course={course} book={Number(searchParams.b) || undefined} />
      ) : (
        <Lessons course={course} selected={Number(searchParams.b)} />
      )}
    </main>
  );
}

async function Items({ course, selected, lessonId }: { course: CourseSummary; selected: number; lessonId?: string }) {
  const book = course.books.find((b) => b.n === selected) ?? course.books[0];
  if (!book) return <div className="banner-info">Giáo trình này chưa có bài nào trên web này.</div>;
  const words = await loadWords(book.lessons.map((l) => l.lessonId));
  const lesson = book.lessons.find((l) => l.lessonId === lessonId) ?? book.lessons.find((l) => (words.get(l.lessonId) ?? []).length > 0) ?? book.lessons[0];
  const parts = lesson ? await loadLessonParts(lesson.lessonId) : [];
  return <ItemExplorer course={course} book={book} words={words} lessonId={lesson?.lessonId} parts={parts} />;
}

async function Lessons({ course, selected }: { course: CourseSummary; selected: number }) {
  const book = course.books.find((b) => b.n === selected) ?? course.books[0];
  if (!book) return <div className="banner-info">Giáo trình này chưa có bài nào trên web này.</div>;
  const words = await loadWords(book.lessons.map((l) => l.lessonId));
  return <LessonMatrix course={course} book={book} words={words} />;
}

/** Bảng chi tiết mà các máy làm học liệu tự gửi. */
async function Machines({ projects: raw, selected }: { projects: Awaited<ReturnType<typeof loadProjects>>; selected?: string }) {
  if (!raw.length) return null;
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
          Bảng chi tiết của máy chủ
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
