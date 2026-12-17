import { redirect } from "next/navigation";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import EmptyState from "@/components/ui/EmptyState";
import AdminSectionTabs from "../../_components/AdminSectionTabs";
import { loadSeriesKeys, loadTree } from "./loadTree";
import { TreeView } from "./TreeView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cây hạt nhân" };

/**
 * Cây sổ cái của máy tạo sách: hạt nhân → Lesson → Book → Collection (docs/van-hanh/may-tao-sach.md).
 * Giai đoạn 1 chỉ đọc: trang không giao việc cho máy nào.
 */
export default async function BookMachineTreePage(props: { searchParams: Promise<{ sach?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/tien-do-hoc-lieu/cay");
  if (!(await isAdmin(userId))) redirect("/");

  const series = await loadSeriesKeys();
  const selected = series.find((s) => s.key === searchParams.sach)?.key ?? series.find((s) => s.key === "english-idioms")?.key ?? series[0]?.key;
  const tree = selected ? await loadTree(selected) : null;

  return (
    <main className="space-y-6">
      <AdminSectionTabs section="content" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-h1">Cây hạt nhân</h1>
        <a href="/admin/tien-do-hoc-lieu" className="text-meta underline">Về trang Học liệu</a>
      </div>
      {series.length > 1 && (
        <nav aria-label="Chọn giáo trình" className="flex flex-wrap gap-2">
          {series.map((s) => (
            <a key={s.key} href={`?sach=${s.key}`} aria-current={s.key === selected ? "page" : undefined} className={`rounded-full border px-3 py-1 text-sm ${s.key === selected ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : "border-token"}`}>
              {s.title}
            </a>
          ))}
        </nav>
      )}
      {tree ? (
        <TreeView data={tree} />
      ) : (
        <EmptyState
          title="Chưa có sổ cái nào"
          description={
            <>
              Chạy <code>pnpm --filter @feedbackme/web exec tsx scripts/book-machine/import-existing.ts --save</code> để nhập hạt nhân của các sách có sẵn.
            </>
          }
        />
      )}
    </main>
  );
}
