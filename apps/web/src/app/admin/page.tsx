import { redirect } from "next/navigation";

/** `/admin` không có nội dung riêng; quyền truy cập do trang đích kiểm tra. */
export default function AdminIndexPage() {
  redirect("/admin/dashboard");
}
