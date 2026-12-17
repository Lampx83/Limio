import { redirect } from "next/navigation";
import { isAdmin } from "@feedbackme/core-lms";
import { prisma } from "@feedbackme/db";
import { auth } from "@/lib/auth";
import { getActiveCourses } from "@/lib/activeCourse";
import { buildBooks, statsFor } from "@/lib/contentProgress";
import { profileForCourse } from "@/lib/courseProfiles";
import AdminSectionTabs from "../_components/AdminSectionTabs";
import { ActiveNote } from "./ActiveCourse";
import { courseOfProject, loadFlows, loadLessonRows, loadProfiles, summarizeCourses } from "./loadMaterials";
import { ItemsView, LessonsView } from "./CourseViews";
import { BooksTable, CoursePicker, OverallBox, ViewTabs, type View } from "./Materials";
import { Detail, Dot, loadProjects, Overview, WorkerBoard, withIdiomContent } from "./Pipeline";
import { ProcessFlow } from "./ProcessFlow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Học liệu" };

/**
 * Một trang cho mọi giáo trình, cùng một khuôn (thầy Lâm 11/12/2026): chọn giáo trình → quy trình sinh học liệu
 * đang chạy đến đâu → từng bài đã có gì. Giáo trình khai bằng dữ liệu (`@/lib/courseProfiles`), trang không viết riêng cho giáo trình nào.
 * Xem docs/van-hanh/tien-do-hoc-lieu.md.
 */
export default async function AdminCourseMaterialsPage(
  props: { searchParams: Promise<{ khoa?: string; xem?: string; b?: string; l?: string; book?: string }> }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/tien-do-hoc-lieu");
  if (!(await isAdmin(userId))) redirect("/");
  // Bảng tích chung đã bỏ: cấu hình biên soạn nằm trong trang chi tiết từng khoá (thầy Lâm 12/12/2026).
  if (searchParams.xem === "chon") redirect("/admin/courses");

  const [projects, declared, active] = await Promise.all([loadProjects(), loadProfiles(), getActiveCourses()]);
  // khoá chưa khai giáo trình cũng xem được, cùng khuôn: tự nó là một giáo trình
  const own = searchParams.khoa && !declared.some((p) => p.key === searchParams.khoa) ? await prisma.course.findUnique({ where: { slug: searchParams.khoa }, select: { slug: true, title: true } }) : null;
  const profiles = own ? [...declared, profileForCourse(declared, own)] : declared;
  const [rows, flows] = await Promise.all([loadLessonRows(profiles), loadFlows(profiles)]);
  const courses = summarizeCourses(profiles, rows, flows, projects, Date.now());

  // đường dẫn cũ chỉ có ?book=english-idioms-1
  const wanted = [searchParams.khoa, searchParams.book?.replace(/-\d+$/, ""), ...active];
  const course = wanted.map((k) => courses.find((c) => c.key === k)).find(Boolean) ?? courses[0]!;
  // Tổng tiến độ nằm ngay đầu «Mỗi mục có gì» (thầy Lâm 12/12/2026); đường dẫn cũ xem=tong/muc đều về trang này.
  const view: View = searchParams.xem === "bai" ? "bai" : "muc";

  return (
    <main className="space-y-6">
      <AdminSectionTabs section="content" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-h1">Học liệu</h1>
        <a href="/admin/tien-do-hoc-lieu/cay" className="text-meta underline">Cây hạt nhân</a>
      </div>
      <CoursePicker courses={courses} selected={course.key} view={view} active={active} />
      <ActiveNote courses={courses} active={active} />
      <ViewTabs course={course} view={view} />
      {view === "bai" ? (
        <LessonsView course={course} selected={Number(searchParams.b)} />
      ) : (
        <>
          <OverallBox title={course.title} overall={course.overall} />
          <ProcessFlow course={course} paused={!active.includes(course.key)} />
          <ItemsView course={course} selected={Number(searchParams.b)} lessonId={searchParams.l} />
          <BooksTable course={course} />
          <Machines projects={projects.filter((p) => courseOfProject(p) === course.key)} selected={searchParams.book} />
        </>
      )}
    </main>
  );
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
