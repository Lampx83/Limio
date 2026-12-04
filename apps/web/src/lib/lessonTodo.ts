/**
 * «Việc chưa xong» ở thanh đáy trang bài: bấm một việc thì trang cuộn tới đúng chỗ làm việc đó.
 * Chỉ tìm trong DOM của trang đang xem; `videoKeys` là các video bắt buộc còn chưa xem đủ, theo thứ tự trong bài.
 */
export type TodoKey = "video" | "listen" | "activities" | "practice" | "scroll";

const SELECTORS: Record<Exclude<TodoKey, "video">, string> = {
  listen: ".btn-listen",
  activities: '[data-lesson-tab="tasks"]',
  practice: "[data-lesson-practice]",
  scroll: "#lesson-end-sentinel",
};

export function todoTarget(key: TodoKey, doc: Document, videoKeys: string[]): HTMLElement | null {
  if (key !== "video") return doc.querySelector<HTMLElement>(SELECTORS[key]);
  const required = videoKeys[0] ? doc.querySelector<HTMLElement>(`video[data-watch-key="${videoKeys[0].replace(/["\\]/g, "")}"]`) : null;
  return required ?? doc.querySelector<HTMLElement>("video");
}

let stopFollowing: (() => void) | null = null;

/** Người học tự cuộn, chạm hay gõ phím: thôi tự cuộn hộ. */
const TAKEOVER = ["wheel", "touchstart", "mousedown", "keydown"];

/**
 * Ảnh trong bài tải muộn (lazy, không khai kích thước) làm trang dài ra giữa lúc cuộn, nên cuộn một lần thì dừng
 * giữa chừng. Dõi chỗ đích vài giây, nó xê dịch thì cuộn lại; người học chạm vào trang thì thôi.
 */
function follow(target: HTMLElement, scroll: () => void, seconds = 4) {
  stopFollowing?.();
  const win = target.ownerDocument.defaultView;
  if (!win) return;
  const where = () => target.getBoundingClientRect().top + win.scrollY;
  let last = where();
  let ticks = 0;
  const stop = () => {
    win.clearInterval(timer);
    TAKEOVER.forEach((e) => win.removeEventListener(e, stop));
    stopFollowing = null;
  };
  const timer = win.setInterval(() => {
    const now = where();
    if (Math.abs(now - last) > 4) {
      last = now;
      scroll();
    }
    if (++ticks >= seconds * 4) stop();
  }, 250);
  TAKEOVER.forEach((e) => win.addEventListener(e, stop, { passive: true }));
  stopFollowing = stop;
}

export function jumpToTodo(key: TodoKey, doc: Document, videoKeys: string[]): boolean {
  const target = todoTarget(key, doc, videoKeys);
  if (!target) return false;
  // Bài tập nằm sau tab: đang ở tab Thảo luận thì mở lại tab Bài tập.
  if (key === "activities" && target.getAttribute("aria-selected") !== "true") target.click();
  const scroll = () => target.scrollIntoView?.({ behavior: "smooth", block: key === "scroll" ? "end" : key === "video" || key === "listen" ? "center" : "start" });
  scroll();
  follow(target, scroll);
  // Nháy viền một lần để mắt bắt được chỗ vừa tới.
  if (key !== "scroll") target.animate?.([{ outline: "3px solid #65a30d", outlineOffset: "4px" }, { outline: "3px solid transparent", outlineOffset: "4px" }], { duration: 1800 });
  return true;
}

/**
 * Mở link bài có «#mục» (mã QR trong sách in): nội dung bài dựng ở trình duyệt SAU khi trang tải xong nên neo sẵn
 * có của trình duyệt trượt mất. Chờ mục hiện ra (tối đa 10 giây) rồi cuộn tới. Trả về hàm huỷ.
 */
export function jumpToHash(win: Window): () => void {
  let id = win.location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // neo mã hoá hỏng: tìm theo nguyên văn
  }
  if (!id) return () => {};
  let ticks = 0;
  const stopWaiting = () => {
    win.clearInterval(timer);
    TAKEOVER.forEach((e) => win.removeEventListener(e, stopWaiting));
  };
  const timer = win.setInterval(() => {
    const target = win.document.getElementById(id);
    if (!target) {
      if (++ticks >= 100) stopWaiting();
      return;
    }
    stopWaiting();
    const scroll = () => target.scrollIntoView?.({ block: "start" });
    scroll();
    // Vừa mở trang, phần phía trên mục còn đang dựng: dõi lâu hơn.
    follow(target, scroll, 10);
  }, 100);
  TAKEOVER.forEach((e) => win.addEventListener(e, stopWaiting, { passive: true }));
  return () => {
    stopWaiting();
    stopFollowing?.();
  };
}
