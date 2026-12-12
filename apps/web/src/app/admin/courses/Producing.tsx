import Link from "next/link";
import { getActiveCourses } from "@/lib/activeCourse";
import { listProductions } from "@/lib/courseFactory/production";
import { loadProjects } from "../tien-do-hoc-lieu/Pipeline";
import { RunButton } from "../tien-do-hoc-lieu/RunButton";
import { toggleMachinesAction } from "../tao-khoa/actions";
import { loadFlows, loadLessonRows, loadProfiles, summarizeCourses } from "../tien-do-hoc-lieu/loadMaterials";

/** Các giáo trình đang sản xuất, đứng đầu trang «Khoá học». Bấm một thẻ ra quy trình và từng bài. */
export async function Producing() {
  const [projects, profiles, active, productions] = await Promise.all([loadProjects(), loadProfiles(), getActiveCourses(), listProductions()]);
  const [rows, flows] = await Promise.all([loadLessonRows(profiles), loadFlows(profiles)]);
  const courses = summarizeCourses(profiles, rows, flows, projects, Date.now());
  const creating = productions.filter((p) => p.course.status === "draft");
  return (
    <section aria-labelledby="dang-san-xuat" className="mb-8 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="dang-san-xuat" className="text-h2">
          Đang sản xuất học liệu
        </h2>
        <Link href="/admin/tien-do-hoc-lieu?xem=chon" prefetch={false} className="link text-sm font-semibold">
          Chọn việc cho máy (bảng tích)
        </Link>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {courses.map((c) => (
          <Card key={c.key} href={`/admin/tien-do-hoc-lieu?khoa=${c.key}`} title={c.title} working={active.includes(c.key)} pct={c.overall.pct} run={<RunButton course={c.key} title={c.title} running={active.includes(c.key)} />}>
            {c.books.length}
            {c.profile.plannedBooks ? `/${c.profile.plannedBooks}` : ""} Book có bài trên web
          </Card>
        ))}
        {creating.map((p) => (
          <Card key={p.courseId} href={`/admin/tao-khoa/${p.courseId}`} title={p.course.title} working={active.includes(p.course.slug)} run={<RunButton course={p.course.slug} title={p.course.title} running={active.includes(p.course.slug)} action={toggleMachinesAction.bind(null, p.courseId, !active.includes(p.course.slug))} />}>
            Đang tạo, {p.confirmedAt ? "đã chốt dàn bài" : "chưa chốt dàn bài"}
          </Card>
        ))}
      </ul>
    </section>
  );
}

function Card({ href, title, working, pct, run, children }: { href: string; title: string; working: boolean; pct?: number | null; run: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <Link href={href} prefetch={false} className="card card-hover flex flex-1 flex-col gap-1 p-3">
        <span className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-sm font-semibold">{title}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${working ? "bg-emerald-600 text-white" : "bg-[rgb(var(--surface-muted))] text-muted"}`}>
            {working ? "Máy đang làm" : "Tạm nghỉ"}
          </span>
        </span>
        {pct !== undefined && (
          <>
            <span className="text-h2 tabular-nums">{pct == null ? "—" : `${pct}%`}</span>
            <span className="block h-2 w-full overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
              <span className="block h-full bg-emerald-500" style={{ width: `${pct ?? 0}%` }} />
            </span>
          </>
        )}
        <span className="text-caption">{children}</span>
      </Link>
      {!working && run}
    </li>
  );
}
