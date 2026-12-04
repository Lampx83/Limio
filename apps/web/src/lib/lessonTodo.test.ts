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

  it("cuộn tới chỗ cần làm; không có chỗ thì báo không", () => {
    page(`<video id="v"></video>`);
    const scroll = vi.fn();
    document.getElementById("v")!.scrollIntoView = scroll;
    expect(jumpToTodo("video", document, [])).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
    expect(jumpToTodo("practice", document, [])).toBe(false);
  });
});
