// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { jumpToTodo, todoTarget } from "./lessonTodo";

const page = (html: string) => { document.body.innerHTML = html; };
afterEach(() => { document.body.innerHTML = ""; });

describe("nhảy tới việc chưa xong của bài", () => {
  it("video: tới video bắt buộc đầu tiên còn chưa xem đủ, không phải video đầu trang", () => {
    page(`<video id="dau"></video><video id="a" data-watch-key="k-a"></video><video id="b" data-watch-key="k-b"></video>`);
    expect(todoTarget("video", document, ["k-b"])?.id).toBe("b");
  });

  it("video: bài không đánh dấu từng video thì tới video đầu tiên", () => {
    page(`<video id="dau"></video><video id="hai"></video>`);
    expect(todoTarget("video", document, [])?.id).toBe("dau");
  });

  it("hoạt động: mở tab bài tập nếu đang ở tab khác", () => {
    page(`<button id="t" data-lesson-tab="tasks" aria-selected="false">Bài tập</button>`);
    const click = vi.fn();
    document.getElementById("t")!.addEventListener("click", click);
    jumpToTodo("activities", document, []);
    expect(click).toHaveBeenCalledOnce();
  });

  it("hoạt động: tab bài tập đang mở thì không bấm lại", () => {
    page(`<button id="t" data-lesson-tab="tasks" aria-selected="true">Bài tập</button>`);
    const click = vi.fn();
    document.getElementById("t")!.addEventListener("click", click);
    jumpToTodo("activities", document, []);
    expect(click).not.toHaveBeenCalled();
  });

  it("bài luyện, nghe giảng và đọc hết bài có chỗ đến riêng", () => {
    page(`<button class="btn-listen" id="nghe"></button><div data-lesson-practice id="luyen"></div><div id="lesson-end-sentinel"></div>`);
    expect(todoTarget("practice", document, [])?.id).toBe("luyen");
    expect(todoTarget("listen", document, [])?.id).toBe("nghe");
    expect(todoTarget("scroll", document, [])?.id).toBe("lesson-end-sentinel");
  });

  describe("ảnh tải muộn làm trang dài ra khi đang cuộn", () => {
    let top = 0;
    const setup = () => {
      vi.useFakeTimers();
      page(`<div data-lesson-practice id="luyen"></div>`);
      const el = document.getElementById("luyen")!;
      const scroll = vi.fn();
      el.scrollIntoView = scroll;
      top = 4000;
      el.getBoundingClientRect = () => ({ top }) as DOMRect;
      jumpToTodo("practice", document, []);
      return scroll;
    };
    afterEach(() => { vi.runOnlyPendingTimers(); vi.useRealTimers(); });

    it("chỗ cần tới bị đẩy xuống thì cuộn lại cho tới nơi", () => {
      const scroll = setup();
      top = 6800;
      vi.advanceTimersByTime(300);
      expect(scroll).toHaveBeenCalledTimes(2);
      expect(scroll).toHaveBeenLastCalledWith({ behavior: "smooth", block: "start" });
      vi.advanceTimersByTime(5000);
      expect(scroll).toHaveBeenCalledTimes(2);
    });

    it("trang không đổi thì chỉ cuộn một lần", () => {
      const scroll = setup();
      vi.advanceTimersByTime(5000);
      expect(scroll).toHaveBeenCalledOnce();
    });

    it("người học tự cuộn thì thôi, không kéo lại", () => {
      const scroll = setup();
      window.dispatchEvent(new Event("wheel"));
      top = 6800;
      vi.advanceTimersByTime(5000);
      expect(scroll).toHaveBeenCalledOnce();
    });

    it("bấm việc khác thì bỏ việc đang đuổi theo", () => {
      const scroll = setup();
      jumpToTodo("practice", document, []);
      top = 6800;
      vi.advanceTimersByTime(300);
      expect(scroll).toHaveBeenCalledTimes(3);
    });
  });

  it("cuộn tới chỗ cần làm; không có chỗ thì báo không", () => {
    page(`<video id="v"></video>`);
    const scroll = vi.fn();
    document.getElementById("v")!.scrollIntoView = scroll;
    expect(jumpToTodo("video", document, [])).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
    expect(jumpToTodo("practice", document, [])).toBe(false);
  });
});
