import { isAdmin } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";

/**
 * Trang quản trị phải tự hỏi hàm này trước khi đọc dữ liệu: `if (!(await viewerIsAdmin())) return null;`.
 *
 * `admin/layout.tsx` chỉ quyết định màn hình hiện gì. Next dựng page song song với layout và gửi kèm dữ liệu của page
 * xuống trình duyệt, kể cả khi layout không vẽ `children`; chuyển trang trong ứng dụng thì layout còn không chạy lại.
 * Trả null là đủ: layout đã hiện câu «Chỉ admin mới truy cập được».
 */
export async function viewerIsAdmin(): Promise<boolean> {
  const session = await auth();
  return !!session?.user?.id && (await isAdmin(session.user.id));
}
