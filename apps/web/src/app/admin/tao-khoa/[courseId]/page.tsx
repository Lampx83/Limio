import { viewerIsAdmin } from "@/lib/adminPage";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActiveCourses, getTicked } from "@/lib/activeCourse";
import { ITEMS } from "@/lib/courseItems";
import { MACHINE_ITEMS, planJobs } from "@/lib/courseFactory/queue";
import { getProduction } from "@/lib/courseFactory/production";
import { getMachinesOn, listJobs } from "@/lib/courseFactory/jobs";
import { Stepper } from "../Stepper";
import { enqueueAllAction, enqueueSampleAction, toggleMachinesAction } from "../actions";
import { OutlineEditor } from "./OutlineEditor";
import { ChooseItems } from "./ChooseItems";
import { JobList } from "./JobList";
import { Sample } from "./Sample";
import { PublishButton } from "./PublishButton";
import { AutoRefresh } from "./AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tạo khoá" };

export default async function Page(props: { params: Promise<{ courseId: string }> }) {
  if (!(await viewerIsAdmin())) return null;
  const params = await props.params;
  const production = await getProduction(params.courseId);
  if (!production) notFound();
  const { course, courseId } = production;

  if (!production.confirmedAt) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <h1 className="text-h1">{course.title}</h1>
        <Stepper now={2} />
        {production.sourceName && (
          <p className="text-sm text-muted">
            AI đọc cả tài liệu {production.sourceName} ({(production.sourceText?.length ?? 0).toLocaleString("vi-VN")} chữ cái) để soạn dàn bài.
          </p>
        )}
        <OutlineEditor courseId={courseId} initial={production.outline} />
      </div>
    );
  }

  const [ticked, jobs, active, machinesOn] = await Promise.all([getTicked(course.slug), listJobs(courseId), getActiveCourses(), getMachinesOn()]);
  const lessons = course.modules.flatMap((m, i) => m.lessons.map((l, j) => [l.id, `Chương ${i + 1}, Bài ${j + 1}: ${l.title}`] as const));
  const sampleId = lessons[0]?.[0] ?? "";
  const machineJobs = jobs.filter((j) => MACHINE_ITEMS.includes(j.item));
  const unfinished = machineJobs.filter((j) => j.status !== "done").length;
  const wholeCourse = machineJobs.some((j) => j.target !== sampleId) || (lessons.length === 1 && machineJobs.length > 0);
  const published = course.status === "published";
  const step = published ? 6 : !jobs.length ? 3 : !wholeCourse ? 4 : unfinished ? 5 : 6;
  const isActive = active.includes(course.slug);
  const canStart = ticked.some((t) => MACHINE_ITEMS.includes(t));
  // Món tích thêm sau khi đã xếp việc thì chưa có trong hàng.
  const queued = new Set(jobs.map((j) => `${j.item}:${j.target}`));
  const added = jobs.length
    ? planJobs(ticked, lessons.map(([id]) => id), wholeCourse ? "all" : "sample").filter((j) => !queued.has(`${j.item}:${j.target}`)).length
    : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-h1">{course.title}</h1>
      <Stepper now={step} />
      <p className="text-sm text-muted">
        Dàn bài đã chốt: {course.modules.length} chương, {lessons.length} bài.{" "}
        <Link href={`/instructor/courses/${courseId}?tab=content`} className="underline">Mở trong trang soạn khoá</Link>
      </p>

      {!isActive && unfinished > 0 && (
        <div className="banner-warning space-y-2">
          <p>Khoá này đang tạm nghỉ nên máy chưa làm. Bấm Chạy để máy làm, cùng lúc với các giáo trình khác đang chạy.</p>
          <form action={toggleMachinesAction.bind(null, courseId, true)}>
            <button type="submit" className="btn btn-secondary btn-sm">Chạy (cho máy làm khoá này)</button>
          </form>
        </div>
      )}
      {isActive && unfinished > 0 && <p className="banner-info">Máy đang làm khoá này. Trang tự cập nhật, đóng đi máy vẫn làm.</p>}
      {isActive && unfinished > 0 && <AutoRefresh />}

      <h2 className="text-h3">Khoá này cần làm những gì?</h2>
      <ChooseItems slug={course.slug} ticked={ticked} />
      {added > 0 && (
        <form action={(wholeCourse ? enqueueAllAction : enqueueSampleAction).bind(null, courseId)}>
          <button type="submit" className="btn btn-secondary">Làm thêm món vừa tích ({added} việc)</button>
        </form>
      )}
      {!jobs.length && (
        <form action={enqueueSampleAction.bind(null, courseId)}>
          <button type="submit" className="btn btn-primary">Làm thử Bài 1</button>
          {!canStart && <p className="mt-1 text-sm text-muted">Tích ít nhất một món ở trên rồi bấm.</p>}
        </form>
      )}

      {jobs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-h3">Bài mẫu: {lessons[0]?.[1]}</h2>
          <Sample courseId={courseId} lessonId={sampleId} jobs={jobs.filter((j) => j.target === sampleId)} />
        </section>
      )}

      {jobs.length > 0 && !wholeCourse && (
        <form action={enqueueAllAction.bind(null, courseId)} className="space-y-1">
          <button type="submit" className="btn btn-primary">Duyệt, làm cả khoá</button>
          <p className="text-sm text-muted">Xếp việc cho cả {lessons.length} bài theo các món đang tích. Bài mẫu không làm lại.</p>
        </form>
      )}

      {jobs.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-h3">Tiến độ</h2>
          <p className="flex flex-wrap gap-x-4 text-sm">
            {MACHINE_ITEMS.filter((item) => machineJobs.some((j) => j.item === item)).map((item) => {
              const mine = machineJobs.filter((j) => j.item === item);
              return (
                <span key={item}>
                  {ITEMS.find((i) => i.key === item)?.label}: <b>{mine.filter((j) => j.status === "done").length}/{mine.length}</b>
                </span>
              );
            })}
          </p>
          <details open={jobs.length <= 12 || jobs.some((j) => j.status !== "done" && j.error)}>
            <summary className="cursor-pointer text-sm text-muted">Từng việc ({jobs.length})</summary>
            <JobList courseId={courseId} jobs={jobs} lessonNames={new Map(lessons)} machinesOn={machinesOn} now={new Date()} />
          </details>
        </section>
      )}

      {published ? (
        <p className="banner-success">
          Khoá đã đăng. <Link href={`/catalog/${course.slug}`} className="underline">Xem trang khoá</Link>
        </p>
      ) : (
        jobs.length > 0 &&
        wholeCourse && (
          <section className="space-y-2">
            <h2 className="text-h3">Đăng khoá</h2>
            <p className="text-sm">
              <Link href={`/learn/${course.slug}`} className="underline">Xem trước như người học</Link>
            </p>
            <PublishButton courseId={courseId} unfinished={unfinished} />
          </section>
        )
      )}
    </div>
  );
}
