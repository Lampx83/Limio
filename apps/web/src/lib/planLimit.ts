import type { PlanLimitDetails } from "@feedbackme/core-lms";

// Thuần, không import runtime từ core-lms: dùng được ở cả client lẫn server component.

const NF = new Intl.NumberFormat("vi-VN");

/** Câu cho học viên: không lộ tên gói hay giá. */
export const PLAN_LIMIT_LEARNER_TEXT: Record<"activity" | "gameshow" | "oral", string> = {
  activity: "Hoạt động đã nhận đủ số lượt gửi.",
  gameshow: "Phòng đã đầy (tối đa {n} người).",
  oral: "Buổi vấn đáp tạm thời chưa nhận thêm lượt. Em hãy báo giảng viên.",
};

/** Giá trị đã chụp = min(giá trị gói, trần cứng); chưa chụp (null) ⇒ trần cứng. */
export function activityCap(stored: number | null, hardCap: number): number {
  return stored == null ? hardCap : Math.min(stored, hardCap);
}

/** Trần cứng theo loại hoạt động (giữ làm trần trên của giá trị chụp). */
export const ACTIVITY_HARD_CAP = { poll: 500, wordCloud: 500, board: 2000 } as const;

/** Giá trị ghi vào cột chụp lúc tạo: null khi tầng gói tắt/không áp, ngược lại min(gói, trần cứng). */
export function snapshotActivityLimit(planLimit: number | null, hardCap: number): number | null {
  return planLimit == null ? null : Math.min(planLimit, hardCap);
}

/** Câu cho giảng viên về trần thí sinh mỗi ca theo gói (dưới ô số thí sinh, form tạo ca). */
export function examSessionCapHint(n: number): string {
  return `Gói của thầy/cô cho tối đa ${NF.format(n)} thí sinh mỗi ca.`;
}

/** Câu "phòng đã đầy" cho học viên, thay {n} bằng sức chứa. */
export function gameshowFullText(cap: number): string {
  return PLAN_LIMIT_LEARNER_TEXT.gameshow.replace("{n}", String(cap));
}

/** Câu cuối của thông báo hạn mức khi người dùng tự nâng cấp được (nguồn cá nhân). Component hiển thị tách câu này ra để thay bằng nút. */
export const PLAN_UPGRADE_HINT = "Thầy/cô có thể nâng cấp gói ở trang Gói tài khoản.";

/** Câu cho giảng viên khi chạm hạn mức. */
export function describePlanLimit(details: PlanLimitDetails): string {
  const used = NF.format(details.used);
  const limit = details.limit == null ? "" : NF.format(details.limit);
  let base: string;
  switch (details.key) {
    case "ai_oral.monthly_attempts":
      base = `Thầy/cô đã dùng ${used}/${limit} lượt vấn đáp AI của gói tháng này.`;
      break;
    case "storage.mb":
      base = `Thầy/cô đã dùng ${used}/${limit} MB dung lượng của gói.`;
      break;
    case "org.max_instructors":
      base = `Tổ chức đã có ${used}/${limit} giáo viên theo gói.`;
      break;
    default:
      base = `Thầy/cô đã dùng ${used}/${limit} theo hạn mức của gói.`;
  }
  if (details.key === "org.max_instructors") {
    // Người đọc là quản trị tổ chức (hoặc admin nền tảng): hướng tới Limio, không phải "quản trị viên".
    return `${base} Liên hệ Limio để nâng gói của tổ chức.`;
  }
  if (details.source === "organization") {
    const who = details.organizationName ? ` của ${details.organizationName}` : "";
    return `${base} Thầy/cô liên hệ quản trị viên${who} để nâng hạn mức.`;
  }
  if (details.source === "individual") {
    return `${base} ${PLAN_UPGRADE_HINT}`;
  }
  return base;
}

/**
 * Câu cho giảng viên khi API trả `plan_limit_reached` (HTTP 409 từ `mapKnownError` hoặc
 * `assertStorageQuotaResponse`); `null` khi body không phải lỗi hạn mức. Dùng ở các
 * nơi tải tệp lên để hiện đúng câu thay cho mã lỗi chung.
 */
export function planLimitMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { error?: unknown; details?: unknown };
  if (b.error !== "plan_limit_reached" || !b.details || typeof b.details !== "object") return null;
  return describePlanLimit(b.details as PlanLimitDetails);
}

/**
 * Như `planLimitMessage` nhưng kèm đích nâng cấp: `upgradeHref` chỉ có khi hạn mức của GÓI CÁ NHÂN
 * (nguồn tổ chức thì giảng viên không tự nâng được). `null` khi body không phải lỗi hạn mức.
 */
export function planLimitAction(body: unknown): { message: string; upgradeHref?: "/me/goi" } | null {
  const message = planLimitMessage(body);
  if (message == null) return null;
  const source = ((body as { details: PlanLimitDetails }).details).source;
  return source === "individual" ? { message, upgradeHref: "/me/goi" } : { message };
}

/** Lỗi ném ra từ luồng tải lên khi chạm hạn mức; `message` là câu cho giảng viên (có thể kết thúc bằng PLAN_UPGRADE_HINT). */
export class PlanLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanLimitError";
  }
}
