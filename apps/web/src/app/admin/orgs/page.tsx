import { viewerIsAdmin } from "@/lib/adminPage";
import OrgsBrowser from "./OrgsBrowser";

export const dynamic = "force-dynamic";

export default async function AdminOrgsPage() {
  if (!(await viewerIsAdmin())) return null;
  return (
    <main>
      <header className="mb-6">
        <h1 className="h-display text-2xl font-bold sm:text-3xl">
          Tổ chức
        </h1>
        <p className="mt-1 text-sm text-muted">
          Mở một tổ chức để cấu hình thương hiệu, loại, gói tài khoản và cấp quyền OrgAdmin.
        </p>
      </header>
      <OrgsBrowser />
    </main>
  );
}
