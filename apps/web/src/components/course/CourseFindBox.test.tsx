// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourseFindBox from "./CourseFindBox";
import { LessonFrameActionsProvider } from "@/components/language/LessonFrameContext";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  push.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.innerHTML = "";
});

const hit = { text: "spill the tea", lessonId: "L1", lessonTitle: "Lesson 1 · Rumours", anchor: "muc-1-spill-the-tea" };
async function type(value: string) {
  const input = host.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void (await vi.advanceTimersByTimeAsync(300)));
}
const mount = () => act(async () => root.render(<CourseFindBox courseId="c1" slug="english-idioms" />));
const answer = (results: unknown[], ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => ({ results }) }));

describe("CourseFindBox", () => {
  it("gõ tên thì hỏi máy chủ, kết quả dẫn thẳng tới mục trong bài; Enter tới kết quả đầu", async () => {
    const fetchMock = answer([hit]);
    vi.stubGlobal("fetch", fetchMock);
    await mount();
    await type("spill");
    expect(fetchMock).toHaveBeenCalledWith("/api/courses/c1/find?q=spill", expect.anything());
    expect(host.querySelector("li a")!.getAttribute("href")).toBe("/learn/english-idioms/lessons/L1#muc-1-spill-the-tea");
    expect(host.textContent).toContain("Lesson 1 · Rumours");
    await act(async () => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(push).toHaveBeenCalledWith("/learn/english-idioms/lessons/L1#muc-1-spill-the-tea");
  });

  it("kết quả kèm nghĩa; luôn có đường tới từ điển của khoá", async () => {
    vi.stubGlobal("fetch", answer([{ ...hit, meaning: "share gossip" }]));
    await mount();
    expect(host.querySelector('a[href="/learn/english-idioms/dictionary"]')).not.toBeNull();
    await type("spill");
    expect(host.querySelector("li")!.textContent).toContain("share gossip");
  });

  it("một chữ Hán thì hỏi ngay; kết quả hiện cả phiên âm", async () => {
    const fetchMock = answer([{ ...hit, text: "件", reading: "jiàn" }]);
    vi.stubGlobal("fetch", fetchMock);
    await mount();
    await type("件");
    expect(fetchMock).toHaveBeenCalledWith("/api/courses/c1/find?q=%E4%BB%B6", expect.anything());
    expect(host.querySelector("li")!.textContent).toContain("jiàn");
  });

  it("một chữ cái thì chưa hỏi", async () => {
    const fetchMock = answer([hit]);
    vi.stubGlobal("fetch", fetchMock);
    await mount();
    await type("s");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("không có kết quả hay máy chủ lỗi thì nói ra", async () => {
    vi.stubGlobal("fetch", answer([]));
    await mount();
    await type("zzz");
    expect(host.textContent).toContain("Không thấy mục nào khớp");
    vi.stubGlobal("fetch", answer([], false));
    await type("zzzz");
    expect(host.textContent).toContain("Chưa tìm được");
  });

  it("trong panel bài học: đi tới kết quả, bằng bấm hay Enter, thì báo khung đóng ngăn kéo", async () => {
    vi.stubGlobal("fetch", answer([hit]));
    const closeDrawer = vi.fn();
    await act(async () =>
      root.render(
        <LessonFrameActionsProvider value={{ openPanel: () => {}, closeDrawer }}>
          <CourseFindBox courseId="c1" slug="english-idioms" />
        </LessonFrameActionsProvider>,
      ),
    );
    await type("spill");
    await act(async () => void host.querySelector("li a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    expect(closeDrawer).toHaveBeenCalledTimes(1);
    await act(async () => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(closeDrawer).toHaveBeenCalledTimes(2);
  });
  it("bấm mở một kết quả thì nhớ lại; lần sau ô còn trống sẽ hiện các kết quả mở gần đây", async () => {
    vi.stubGlobal("fetch", answer([hit, { ...hit, text: "lend an ear", anchor: "muc-2-lend-an-ear" }]));
    await mount();
    expect(host.textContent).not.toContain("Vừa mở gần đây");
    await type("spill");
    await act(async () => void host.querySelector("li a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await act(async () => root.unmount());
    root = createRoot(host);
    await mount();
    expect(host.textContent).toContain("Vừa mở gần đây");
    expect(host.querySelector("li a")!.getAttribute("href")).toBe("/learn/english-idioms/lessons/L1#muc-1-spill-the-tea");
    await type("spill");
    expect(host.textContent).not.toContain("Vừa mở gần đây");
  });

  it("Enter tới kết quả đầu cũng được nhớ; mỗi khoá nhớ riêng", async () => {
    vi.stubGlobal("fetch", answer([hit]));
    await mount();
    await type("spill");
    await act(async () => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(JSON.parse(localStorage.getItem("limio:recent-finds:c1")!)).toHaveLength(1);
    expect(localStorage.getItem("limio:recent-finds:c2")).toBeNull();
  });

  it("nút Xoá làm trống danh sách gần đây", async () => {
    localStorage.setItem("limio:recent-finds:c1", JSON.stringify([hit]));
    vi.stubGlobal("fetch", answer([]));
    await mount();
    expect(host.querySelectorAll("li")).toHaveLength(1);
    await act(async () => void host.querySelector<HTMLButtonElement>("button[data-clear-recent]")!.click());
    expect(host.querySelectorAll("li")).toHaveLength(0);
    expect(localStorage.getItem("limio:recent-finds:c1")).toBeNull();
  });
});
