/**
 * Vấn đáp AI trừ token vào ví của chủ chi phí của đề (docs/tieu-chi/goi-tai-khoan.md §5.3).
 * Ví nằm ở core-feedback mà core-lms không được gọi sang (CLAUDE.md §4.3), nên apps/web
 * đăng ký lúc khởi động một hàm trả lời "người này còn ngân sách token không".
 *
 * Giữ trên globalThis chứ không ở biến module, cùng lý do với
 * `setPlanTokenAllowanceResolver`: instrumentation và route handler là hai bản module.
 * Chưa đăng ký (script, test) ⇒ không kiểm.
 */
import { ExamError } from "./types";

export type OralOwnerBudgetCheck = (userId: string) => Promise<boolean>;

const KEY = Symbol.for("feedbackme.oralOwnerTokenBudgetCheck");
type Holder = { [KEY]?: OralOwnerBudgetCheck | null };

export function setOralOwnerTokenBudgetCheck(fn: OralOwnerBudgetCheck | null): void {
  (globalThis as Holder)[KEY] = fn;
}

/** Chủ chi phí còn token cho ít nhất một lượt? Chưa đăng ký hàm kiểm thì coi như còn. */
export async function hasOralOwnerTokenBudget(ownerUserId: string): Promise<boolean> {
  const check = (globalThis as Holder)[KEY] ?? null;
  if (!check) return true;
  return check(ownerUserId);
}

/** Ném `oral_owner_no_tokens` khi ví của chủ chi phí đã hết. Chỉ gọi ở chỗ bắt đầu lượt MỚI hoặc mở buổi. */
export async function assertOralOwnerTokenBudget(ownerUserId: string): Promise<void> {
  if (!(await hasOralOwnerTokenBudget(ownerUserId))) {
    throw new ExamError("oral_owner_no_tokens", { ownerUserId });
  }
}
