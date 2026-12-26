import { redirect } from "next/navigation";

/** `/me` không có nội dung riêng; thư xác nhận mua trọn bộ gửi trước 24/12/2026 trỏ về đây. */
export default function MePage() {
  redirect("/me/enrollments");
}
