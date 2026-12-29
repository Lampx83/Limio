import { viewerIsAdmin } from "@/lib/adminPage";
import Link from "next/link";
import { listProductions } from "@/lib/courseFactory/production";
import DateTime from "@/components/ui/DateTime";
import { NewCourseForm } from "./NewCourseForm";
import { Stepper } from "./Stepper";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tạo khoá mới" };

export default async function Page() {
  if (!(await viewerIsAdmin())) return null;
  const productions = await listProductions();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-h1">Tạo khoá mới</h1>
      <Stepper now={1} />
      <NewCourseForm />
      {productions.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-h3">Khoá đang tạo</h2>
          <ul className="space-y-2">
            {productions.map((p) => (
              <li key={p.courseId}>
                <Link href={`/admin/tao-khoa/${p.courseId}`} className="card card-hover flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{p.course.title}</span>
                  <span className="text-sm text-muted">
                    {p.confirmedAt ? "Đã chốt dàn bài" : "Chưa chốt dàn bài"} · <DateTime value={p.createdAt} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
