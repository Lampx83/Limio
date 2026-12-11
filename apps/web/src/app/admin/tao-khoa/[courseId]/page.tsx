import Link from "next/link";
import { notFound } from "next/navigation";
import { getTicked } from "@/lib/activeCourse";
import { SOURCE_LIMIT } from "@/lib/courseFactory/outline";
import { getProduction } from "@/lib/courseFactory/production";
import { listJobs } from "@/lib/courseFactory/jobs";
import { Stepper } from "../Stepper";
import { enqueueSampleAction } from "../actions";
import { OutlineEditor } from "./OutlineEditor";
import { ChooseItems } from "./ChooseItems";
import { JobList } from "./JobList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tạo khoá" };

export default async function Page({ params }: { params: { courseId: string } }) {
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
            AI bám theo tài liệu {production.sourceName}
            {(production.sourceText?.length ?? 0) > SOURCE_LIMIT && ". Tài liệu dài nên AI chỉ đọc được phần đầu, hãy kiểm các chương cuối"}.
          </p>
        )}
        <OutlineEditor courseId={courseId} initial={production.outline} />
      </div>
    );
  }

  const [ticked, jobs] = await Promise.all([getTicked(course.slug), listJobs(courseId)]);
  const lessons = course.modules.flatMap((m, i) => m.lessons.map((l, j) => [l.id, `Chương ${i + 1}, Bài ${j + 1}: ${l.title}`] as const));
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-h1">{course.title}</h1>
      <Stepper now={3} />
      <p className="text-sm text-muted">
        Dàn bài đã chốt: {course.modules.length} chương, {lessons.length} bài.{" "}
        <Link href={`/instructor/courses/${courseId}?tab=content`} className="underline">Mở trong trang soạn khoá</Link>
      </p>
      <h2 className="text-h3">Khoá này cần làm những gì?</h2>
      <ChooseItems slug={course.slug} ticked={ticked} />
      <p className="banner-warning">
        Máy sinh nội dung cho khoá mới đang được xây. Bấm làm thử thì việc vào hàng và chờ ở đó; bước 4 đến 6 chưa dùng được.
      </p>
      <form action={enqueueSampleAction.bind(null, courseId)}>
        <button type="submit" className="btn btn-primary">Làm thử Bài 1</button>
      </form>
      {jobs.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-h3">Việc đã xếp hàng</h2>
          <JobList courseId={courseId} jobs={jobs} lessonNames={new Map(lessons)} now={new Date()} />
        </section>
      )}
    </div>
  );
}
