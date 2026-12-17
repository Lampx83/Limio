import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Trang cây đã gộp vào trang Học liệu (thầy Lâm 17/12/2026): đường dẫn cũ chuyển về đó, giữ giáo trình đang chọn. */
export default async function BookMachineTreePage(props: { searchParams: Promise<{ sach?: string }> }) {
  const { sach } = await props.searchParams;
  redirect(`/admin/tien-do-hoc-lieu${sach ? `?khoa=${encodeURIComponent(sach)}` : ""}#so-cai`);
}
