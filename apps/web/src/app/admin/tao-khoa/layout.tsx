import AdminSectionTabs from "../_components/AdminSectionTabs";

/** Tạo khoá mở từ trang «Khoá học», nên giữ thanh tab của khu đó để quay lại được. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AdminSectionTabs section="content" />
      {children}
    </>
  );
}
