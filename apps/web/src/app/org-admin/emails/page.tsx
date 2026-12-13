import { redirect } from "next/navigation";
import { isAnyOrgAdmin, listTemplatesForScope } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getActiveOrg } from "@/lib/activeOrg";
import EmptyState from "@/components/ui/EmptyState";
import EmailListClient from "../../admin/emails/EmailListClient";

export const dynamic = "force-dynamic";

export default async function OrgEmailsPage(
  props: {
    searchParams: Promise<{ scope?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/signin?callbackUrl=/org-admin/emails");
  const userId = session.user.id;
  if (!(await isAnyOrgAdmin(userId))) {
    return (
      <EmptyState
        title="Không có quyền"
        description="Bạn cần là quản trị viên trường để xem trang này."
      />
    );
  }

  // Chỉ liệt kê (các) trường mà user này là OrgAdmin — không có "Toàn hệ
  // thống" như bên /admin/emails, vì đó là phạm vi của Platform Admin.
  // Chỉ tổ chức đang chọn của khu quản trị (quyền vào nó đã kiểm khi chọn).
  const activeOrg = await getActiveOrg(userId);
  const grants = activeOrg ? [{ organization: { id: activeOrg.id, code: activeOrg.code, name: activeOrg.name } }] : [];
  if (grants.length === 0) {
    return (
      <EmptyState
        title="Chưa được gán trường nào"
        description="Bạn là Platform Admin nhưng chưa được gán làm OrgAdmin cho trường nào."
      />
    );
  }
  const scopes = grants.map((g) => ({
    id: g.organization.id,
    label: `${g.organization.name} (${g.organization.code})`,
  }));

  const scopeParam = (searchParams.scope ?? "").trim();
  const isValidScope = scopes.some((s) => s.id === scopeParam);
  const activeScopeId = isValidScope ? scopeParam : scopes[0]!.id;

  const items = await listTemplatesForScope({ organizationId: activeScopeId });

  return (
    <div>
      <div className="mb-6">
        <span className="chip-brand">OrgAdmin</span>
        <h1 className="mt-3 h-display text-2xl font-bold">Mẫu email</h1>
        <p className="mt-1 text-sm text-muted">
          Tuỳ biến nội dung email tự động gửi cho user thuộc trường bạn. Mẫu
          chưa override sẽ dùng theo mẫu chung của nền tảng.
        </p>
      </div>

      <EmailListClient
        scopes={scopes}
        activeScopeId={activeScopeId}
        basePath="/org-admin/emails"
        items={items.map((i) => ({
          ...i,
          updatedAt: i.updatedAt.toISOString(),
        }))}
      />
    </div>
  );
}
