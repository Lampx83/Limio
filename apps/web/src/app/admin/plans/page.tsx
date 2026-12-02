import { redirect } from "next/navigation";
import { isAdmin, listTrialOverages } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import PlansEditor from "./PlansEditor";
import { DateTime, EmptyState } from "@/components/ui";
import { LIMIT_LABELS } from "@/lib/planAdminUi";
import AdminSectionTabs from "../_components/AdminSectionTabs";

export const dynamic = "force-dynamic";

export default async function AdminPlansPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/signin?next=/admin/plans");
  if (!(await isAdmin(userId))) redirect("/");

  const overages = await listTrialOverages();

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 lg:px-6">
      <AdminSectionTabs section="commerce" />
      <h1 className="text-h1">Gói tài khoản</h1>
      <p className="mt-1 text-meta">
        Sửa quyền lợi và giá của từng gói. Việc gán gói cho tổ chức hoặc người dùng làm ở trang chi tiết của họ.
      </p>
      <PlansEditor />
      <section className="mt-10">
        <h2 className="text-h3">Người dùng thử vượt mức gói tham chiếu</h2>
        <p className="mt-1 text-meta">
          Ghi lại trong 30 ngày gần nhất, để chào gói lớn trước khi hết dùng thử (01/03/2027).
        </p>
        {overages.length === 0 ? (
          <EmptyState className="mt-4" title="Chưa có ai vượt mức" />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-body">
              <thead className="text-meta">
                <tr>
                  <th className="py-2 pr-4 font-medium">Người dùng</th>
                  <th className="py-2 pr-4 font-medium">Hạn mức</th>
                  <th className="py-2 pr-4 font-medium">Đã dùng / mức tham chiếu</th>
                  <th className="py-2 font-medium">Lần gần nhất</th>
                </tr>
              </thead>
              <tbody>
                {overages.map((o) => (
                  <tr key={`${o.userId}:${o.key}`} className="border-t border-token">
                    <td className="py-2 pr-4">
                      <div>{o.displayName || o.email}</div>
                      {o.displayName && <div className="text-caption">{o.email}</div>}
                    </td>
                    <td className="py-2 pr-4">{LIMIT_LABELS[o.key] ?? o.key}</td>
                    <td className="py-2 pr-4">
                      {o.used} / {o.referenceLimit}
                    </td>
                    <td className="py-2">
                      <DateTime value={o.lastAt} format="datetime" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
