import { isSignInLocked } from "@feedbackme/core-lms";

// Phiên là JWT nên không có bảng phiên để xoá: mỗi tiến trình hỏi lại DB tối đa một phút một lần cho mỗi người, và
// tài khoản bị khoá thì phiên bị huỷ ở lượt hỏi kế tiếp.
const RECHECK_MS = 60_000;
const seen = new Map<string, { at: number; locked: boolean }>();

/** Tài khoản của phiên này có bị khoá đăng nhập không. Lỗi DB ⇒ coi như không khoá, để không đá người đang học ra. */
export async function isSessionLocked(
  userId: string,
  check: (id: string) => Promise<boolean> = isSignInLocked,
  now: number = Date.now(),
): Promise<boolean> {
  const prev = seen.get(userId);
  if (prev && now - prev.at < RECHECK_MS) return prev.locked;
  let locked = prev?.locked ?? false;
  try {
    locked = await check(userId);
  } catch {
    // giữ kết quả lần trước
  }
  if (seen.size > 5000) seen.clear();
  seen.set(userId, { at: now, locked });
  return locked;
}
