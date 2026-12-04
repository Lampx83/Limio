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

/**
 * Ảnh trong bài tải muộn (lazy, không khai kích thước) làm trang dài ra giữa lúc cuộn, nên cuộn một lần thì dừng
 * giữa chừng. Dõi chỗ đích vài giây, nó xê dịch thì cuộn lại; người học chạm vào trang thì thôi.
 */
function follow(target: HTMLElement, scroll: () => void) {
  stopFollowing?.();
  const win = target.ownerDocument.defaultView;
  if (!win) return;
  const where = () => target.getBoundingClientRect().top + win.scrollY;
  const events = ["wheel", "touchstart", "mousedown", "keydown"];
  let last = where();
  let ticks = 0;
  const stop = () => {
    win.clearInterval(timer);
    events.forEach((e) => win.removeEventListener(e, stop));
    stopFollowing = null;
  };
  const timer = win.setInterval(() => {
    const now = where();
    if (Math.abs(now - last) > 4) {
      last = now;
      scroll();
    }
    if (++ticks >= 16) stop();
  }, 250);
  events.forEach((e) => win.addEventListener(e, stop, { passive: true }));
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
