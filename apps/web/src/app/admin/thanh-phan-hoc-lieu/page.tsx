import { redirect } from "next/navigation";
import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import AdminSectionTabs from "../_components/AdminSectionTabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mỗi thành ngữ có gì" };

/**
 * Chọn Book, chọn thành ngữ của khoá English Idioms, xem mọi thứ đã sinh cho thành ngữ đó (chữ, IPA, tiếng đọc, tranh, 4 khung phim, clip, phim ráp,
 * bài tập); thứ dùng chung cho nhiều thành ngữ được đánh dấu (thầy Lâm 09/12/2026). Trang tĩnh nằm ở /read/english-idioms-xem, dựng bởi
 * scripts/content/english-idioms/xem/build_xem.py trên máy sinh nội dung; đây chỉ là khung nhúng trong admin.
 */
export default async function AdminComponentsPage() {
  const userId = (await auth())?.user?.id;
  if (!userId) redirect("/signin?next=/admin/thanh-phan-hoc-lieu");
  if (!(await isAdmin(userId))) redirect("/");
  return (
    <main className="space-y-4">
      <AdminSectionTabs section="content" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-h1">Mỗi thành ngữ có gì</h1>
        <a href="/read/english-idioms-xem/index.html" target="_blank" rel="noopener" className="link text-sm">
          Mở toàn màn hình
        </a>
      </div>
      <iframe
        title="Mỗi thành ngữ có gì"
        src="/read/english-idioms-xem/index.html"
        className="w-full rounded-lg border border-token bg-white"
        style={{ height: "calc(100vh - 12rem)", minHeight: "32rem" }}
      />
    </main>
  );
}
