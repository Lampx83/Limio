import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LISTENING_KIND_LABELS } from "@feedbackme/core-feedback";
import { CourseAuthzError, ListeningError, canGradeCourse, getListeningOverview, type ListeningCell } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { formatDate } from "@/lib/datetime";
import { placementText } from "@/lib/placementView";

export const dynamic = "force-dynamic";

function Cell({ cell }: { cell: ListeningCell }) {
  if (cell.state === "none") return <span className="text-faint" aria-label="Chưa làm">–</span>;
  return (
    <span className="block whitespace-nowrap">
      <span className="block font-medium tabular-nums">{cell.first.total > 0 ? `${cell.first.correct}/${cell.first.total}` : "–"}</span>
      <span className={`block text-xs ${cell.state === "done" ? "text-success-700" : "text-muted"}`}>{cell.state === "done" ? "Đã xong" : `Đang làm ${cell.steps.done}/${cell.steps.total}`}</span>
    </span>
  );
}

/** Kết quả luyện nghe cả lớp: mỗi sinh viên một dòng, mỗi bài một cột (?lop=). */
export default async function ListeningResultsPage(props: { params: Promise<{ id: string }>; searchParams?: Promise<{ lop?: string | string[] }> }) {
  const [{ id }, search] = await Promise.all([props.params, props.searchParams]);
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/instructor/courses/${id}/luyen-nghe`);
  let view;
  try {
    view = await getListeningOverview(session.user.id, id, typeof search?.lop === "string" ? search.lop : undefined);
  } catch (e) {
    if (e instanceof ListeningError || (e instanceof CourseAuthzError && e.code === "not_found")) notFound();
    if (e instanceof CourseAuthzError) redirect("/instructor/courses");
    throw e;
  }
  const backHref = (await canGradeCourse(session.user.id, id)) ? `/instructor/courses/${id}?tab=sections` : `/org-admin/lop-hoc?khoa=${id}`;
  return (
    <main>
      <Link href={backHref} className="text-sm font-medium text-lime-700 hover:underline dark:text-lime-400">← {view.courseTitle}</Link>
      <h1 className="mt-3 text-h2">Kết quả luyện nghe</h1>
      <p className="mt-2 max-w-3xl text-body text-muted">
        Số trong ô là số ô form đúng ở lần kiểm tra đầu tiên, không tính hội thoại sinh viên đã xem lời thoại trước. Bấm tên sinh viên để xem từng câu trả lời, hai phiếu Pre, Post và gợi ý đã nhận.
      </p>
      {view.sections.length > 1 && (
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Chọn lớp">
          {view.sections.map((s) => (
            <Link key={s.id} href={`/instructor/courses/${id}/luyen-nghe?lop=${s.id}`} aria-current={s.id === view.selected ? "page" : undefined} className={s.id === view.selected ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{s.label}</Link>
          ))}
        </nav>
      )}
      {view.selected === null ? (
        <p className="mt-6 text-body text-muted">Chưa có lớp nào để xem.</p>
      ) : view.lessons.length === 0 ? (
        <p className="mt-6 text-body text-muted">Khoá này chưa có bài nghe ba giai đoạn.</p>
      ) : view.rows.length === 0 ? (
        <p className="mt-6 text-body text-muted">Lớp chưa có học viên nào.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-token bg-[rgb(var(--surface))]">
          <table className="w-full text-sm">
            <thead className="bg-[rgb(var(--surface-muted))] text-left text-muted">
              <tr className="border-b border-token">
                <th className="sticky left-0 z-10 bg-[rgb(var(--surface-muted))] px-3 py-2 font-medium">Sinh viên</th>
                {view.hasPlacement && <th className="whitespace-nowrap px-3 py-2 font-medium">Đầu vào</th>}
                <th className="whitespace-nowrap px-3 py-2 font-medium">Bài đã xong</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Đúng lần đầu</th>
                <th className="whitespace-nowrap px-3 py-2 font-medium">Hay sai ở</th>
                {view.lessons.map((l, i) => <th key={l.contentItemId} title={l.title} className="whitespace-nowrap px-3 py-2 font-medium">Bài {i + 1}</th>)}
                <th className="whitespace-nowrap px-3 py-2 font-medium">Làm gần nhất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-token">
              {view.rows.map((r) => (
                <tr key={r.userId}>
                  <td className="sticky left-0 z-10 bg-[rgb(var(--surface))] px-3 py-2">
                    <Link href={`/instructor/courses/${id}/luyen-nghe/${r.userId}`} className="block w-32 font-medium text-lime-700 hover:underline dark:text-lime-400 sm:w-40">{r.displayName}</Link>
                    <span className="block w-32 truncate text-xs text-muted sm:w-40">{r.email}</span>
                  </td>
                  {r.placement && <td className="whitespace-nowrap px-3 py-2">{placementText(r.placement)}</td>}
                  <td className="px-3 py-2 tabular-nums">{r.finished}/{view.lessons.length}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{r.first.total > 0 ? `${r.first.correct}/${r.first.total} (${Math.round((r.first.correct / r.first.total) * 100)}%)` : "–"}</td>
                  <td className="min-w-[8rem] px-3 py-2">{r.weakest ? LISTENING_KIND_LABELS[r.weakest] : "–"}</td>
                  {r.cells.map((c, i) => <td key={view.lessons[i]!.contentItemId} className="px-3 py-2"><Cell cell={c} /></td>)}
                  <td className="whitespace-nowrap px-3 py-2">{r.lastAt ? formatDate(r.lastAt) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
