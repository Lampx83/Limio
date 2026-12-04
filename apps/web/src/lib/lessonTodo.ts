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

export function jumpToTodo(key: TodoKey, doc: Document, videoKeys: string[]): boolean {
  const target = todoTarget(key, doc, videoKeys);
  if (!target) return false;
  // Bài tập nằm sau tab: đang ở tab Thảo luận thì mở lại tab Bài tập.
  if (key === "activities" && target.getAttribute("aria-selected") !== "true") target.click();
  target.scrollIntoView?.({ behavior: "smooth", block: key === "scroll" ? "end" : key === "video" || key === "listen" ? "center" : "start" });
  // Nháy viền một lần để mắt bắt được chỗ vừa tới.
  if (key !== "scroll") target.animate?.([{ outline: "3px solid #65a30d", outlineOffset: "4px" }, { outline: "3px solid transparent", outlineOffset: "4px" }], { duration: 1800 });
  return true;
}
