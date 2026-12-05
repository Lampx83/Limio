import { unstable_cache } from "next/cache";
import { getPlanSubjectKind, plansEnabled } from "@feedbackme/core-lms";

// Vai ít khi đổi → cache 60s theo userId như các truy vấn vai khác của layout giảng viên.
const isTeachingCached = unstable_cache(
  async (userId: string) => (await getPlanSubjectKind(userId)) === "teaching",
  ["plans-menu-teaching"],
  { revalidate: 60 },
);

/**
 * Có hiện mục "Gói tài khoản" và thanh báo gói không: tầng gói bật VÀ người này là người
 * giảng dạy (đúng điều kiện trang /me/goi mở được). Giám thị thuần, admin nền tảng ⇒ false.
 * Tầng gói tắt thì không truy vấn gì.
 */
export async function getPlansMenu(userId: string): Promise<boolean> {
  if (!plansEnabled()) return false;
  try {
    return await isTeachingCached(userId);
  } catch (e) {
    console.error("[plans-menu] kind_lookup_failed", e instanceof Error ? e.message : e);
    return false;
  }
}
