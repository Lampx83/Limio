import { viewerIsAdmin } from "@/lib/adminPage";
import { prisma } from "@feedbackme/db";
import { getEmailUsageStats, listTemplatesForScope } from "@feedbackme/core-lms";
import EmailUsage from "./EmailUsage";
import EmailListClient from "./EmailListClient";

export const dynamic = "force-dynamic";

export default async function AdminEmailsPage(
  props: {
    searchParams: Promise<{ scope?: string }>;
  }
) {
  if (!(await viewerIsAdmin())) return null;
  const searchParams = await props.searchParams;
  const scopeParam = (searchParams.scope ?? "global").trim();

  // Platform admin (admin/layout already gated this) can see global + every org.
  const orgs = await prisma.organization.findMany({
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });
  const scopes = [
    { id: "global", label: "Toàn hệ thống (mặc định)" },
    ...orgs.map((o) => ({ id: o.id, label: `${o.name} (${o.code})` })),
  ];

  const isValidScope = scopes.some((s) => s.id === scopeParam);
  const activeScopeId = isValidScope ? scopeParam : "global";

  // Thống kê chỉ đọc; nếu bảng log chưa có (migration chưa chạy) thì bỏ qua thay vì làm sập trang.
  const usage = await getEmailUsageStats().catch(() => null);

  const items = await listTemplatesForScope(
    activeScopeId === "global"
      ? "global"
      : { organizationId: activeScopeId },
  );

  return (
    <div>
      <div className="mb-6">
        <span className="chip-brand">Admin</span>
        <h1 className="mt-3 h-display text-2xl font-bold">Email templates</h1>
        <p className="mt-1 text-sm text-muted">
          Quản lý nội dung email tự động gửi cho người dùng. Có thể tuỳ biến
          riêng cho từng trường (override) hoặc dùng mẫu chung toàn hệ thống.
        </p>
      </div>

      {usage && <EmailUsage stats={usage} />}

      <EmailListClient
        scopes={scopes}
        activeScopeId={activeScopeId}
        items={items.map((i) => ({
          ...i,
          updatedAt: i.updatedAt.toISOString(),
        }))}
      />
    </div>
  );
}
