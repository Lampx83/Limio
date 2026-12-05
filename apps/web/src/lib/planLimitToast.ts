import { apiUrl } from "@/lib/apiUrl";
import { PLAN_UPGRADE_HINT } from "@/lib/planLimit";
import { toast } from "@/lib/toast";

/**
 * Toast lỗi cho thông báo hạn mức (chuỗi từ `planLimitMessage`). Gói cá nhân thì bỏ câu gợi ý cuối
 * (đã có nút) và thêm nút "Nâng cấp gói"; nguồn tổ chức thì hiện nguyên câu, không nút.
 */
export function toastPlanLimit(message: string, opts: { description?: string } = {}) {
  if (!message.endsWith(PLAN_UPGRADE_HINT)) return toast.error(message, opts);
  return toast.error(message.slice(0, -PLAN_UPGRADE_HINT.length).trimEnd(), {
    ...opts,
    duration: 8000,
    action: { label: "Nâng cấp gói", onClick: () => window.location.assign(apiUrl("/me/goi")) },
  });
}
