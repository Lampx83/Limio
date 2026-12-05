// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jumpToHash } from "./lessonTodo";

/**
 * Link có «#muc-…» (mã QR trong sách in): nội dung bài được dựng ở trình duyệt SAU khi trang tải xong,
 * nên cuộn theo neo sẵn có của trình duyệt trượt mất và người đọc đứng ở đầu trang.
 */
describe("mở link bài có neo thì tới đúng mục", () => {
  let scroll: ReturnType<typeof vi.fn>;
  const render = (id: string) => {
    const el = document.createElement("h2");
    el.id = id;
    el.scrollIntoView = scroll as unknown as Element["scrollIntoView"];
    document.body.appendChild(el);
    return el;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    scroll = vi.fn();
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    document.body.innerHTML = "";
    window.history.replaceState(null, "", "/");
  });

  it("mục dựng muộn: chờ nó hiện ra rồi cuộn tới", () => {
    window.history.replaceState(null, "", "/bai#muc-3-big-cheese");
    jumpToHash(window);
    vi.advanceTimersByTime(600);
    expect(scroll).not.toHaveBeenCalled();
    render("muc-3-big-cheese");
    vi.advanceTimersByTime(200);
    expect(scroll).toHaveBeenCalledWith({ block: "start" });
  });

  it("đã tới nơi mà ảnh phía trên tải muộn đẩy mục xuống thì cuộn lại", () => {
    window.history.replaceState(null, "", "/bai#muc-a");
    let top = 4000;
    render("muc-a").getBoundingClientRect = () => ({ top }) as DOMRect;
    jumpToHash(window);
    vi.advanceTimersByTime(200);
    top = 6800;
    vi.advanceTimersByTime(300);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("mạng chậm, phần phía trên dựng sau mấy giây vẫn cuộn lại cho đúng chỗ", () => {
    window.history.replaceState(null, "", "/bai#bai-tap");
    let top = 900;
    render("bai-tap").getBoundingClientRect = () => ({ top }) as DOMRect;
    jumpToHash(window);
    vi.advanceTimersByTime(6000);
    top = 7000;
    vi.advanceTimersByTime(300);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("người đọc đã tự cuộn trong lúc chờ thì không giật trang đi", () => {
    window.history.replaceState(null, "", "/bai#muc-a");
    jumpToHash(window);
    window.dispatchEvent(new Event("wheel"));
    render("muc-a");
    vi.advanceTimersByTime(1000);
    expect(scroll).not.toHaveBeenCalled();
  });

  it("neo có ký tự mã hoá vẫn tìm ra mục", () => {
    window.history.replaceState(null, "", "/bai#m%E1%BB%A5c");
    render("mục");
    jumpToHash(window);
    vi.advanceTimersByTime(200);
    expect(scroll).toHaveBeenCalled();
  });

  it("neo trỏ vào chỗ không có thì thôi chờ sau một lúc", () => {
    window.history.replaceState(null, "", "/bai#khong-co");
    jumpToHash(window);
    vi.advanceTimersByTime(15000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("huỷ (rời trang) thì dừng chờ; link không có neo thì không chờ", () => {
    window.history.replaceState(null, "", "/bai#muc-a");
    jumpToHash(window)();
    expect(vi.getTimerCount()).toBe(0);
    window.history.replaceState(null, "", "/bai");
    jumpToHash(window);
    expect(vi.getTimerCount()).toBe(0);
  });
});
