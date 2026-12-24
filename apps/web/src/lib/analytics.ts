/**
 * Gửi sự kiện sang Google Analytics (GA4) để biết khách dừng ở bước nào: xem → bấm đăng nhập → vào được → ghi danh.
 *
 * Đây chỉ là số đếm cho trang web; lịch sử học thật vẫn nằm ở bảng `LearningEvent`. Không bao giờ gửi tên, email hay mã người dùng.
 * Máy chủ chưa cấu hình GA thì mọi lời gọi là không làm gì. Lỗi ở đây không được chặn thao tác của người dùng.
 */
export type AnalyticsEvent =
  /** Bấm nút đăng nhập. `method`, `in_app` (tên ứng dụng đang nhúng trang, hoặc "none"). */
  | "sign_in_click"
  /** Vào được sau khi bấm. Tên chuẩn của GA4. */
  | "login"
  /** Tạo tài khoản bằng email. Tên chuẩn của GA4. */
  | "sign_up"
  /** Ghi danh thành công. `course` là slug khoá. */
  | "join_course"
  /** Trang đăng nhập mở trong Zalo, Messenger… */
  | "in_app_notice"
  /** Bấm «Mở bằng Safari» hoặc «Sao chép liên kết» ở thông báo đó. */
  | "in_app_action";

type Params = Record<string, string | number | boolean>;
type Gtag = (command: "event", name: string, params?: Params) => void;

const gtag = (): Gtag | undefined => (window as unknown as { gtag?: Gtag }).gtag;

/** `gtag` nạp sau khi trang hiện, nên sự kiện lúc vừa mở trang phải chờ; quá 10 giây thì thôi. */
export function trackEvent(name: AnalyticsEvent, params: Params = {}, triesLeft = 20): void {
  if (typeof window === "undefined") return;
  try {
    const g = gtag();
    if (g) g("event", name, params);
    else if (triesLeft > 0) setTimeout(() => trackEvent(name, params, triesLeft - 1), 500);
  } catch {
    // số đếm hỏng thì bỏ, không ảnh hưởng người dùng
  }
}

const PENDING_KEY = "limio:login-pending";

/** Ghi lại lúc bấm đăng nhập: Google đưa người dùng sang trang khác rồi mới quay về, nên phải nhớ qua sessionStorage. */
export function markLoginStarted(method: string, inApp: string): void {
  trackEvent("sign_in_click", { method, in_app: inApp });
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ method, in_app: inApp }));
  } catch {
    // trình duyệt chặn lưu: chỉ mất số đếm "login"
  }
}

/** Gọi khi trang đã có người đăng nhập: có lần bấm đang chờ thì ghi "login" đúng một lần. */
export function finishLogin(signedIn: boolean): void {
  if (!signedIn) return;
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return;
    sessionStorage.removeItem(PENDING_KEY);
    trackEvent("login", JSON.parse(raw) as Params);
  } catch {
    // như trên
  }
}
