import { redirect } from "next/navigation";

/** Đã gộp vào trang Học liệu (thầy Lâm 11/12/2026); giữ địa chỉ cũ cho đường dẫn đã lưu. */
export default function Page() {
  redirect("/admin/tien-do-hoc-lieu?khoa=english-idioms&xem=bai");
}
