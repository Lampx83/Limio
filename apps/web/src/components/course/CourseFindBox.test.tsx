// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourseFindBox from "./CourseFindBox";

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
    expect(host.querySelector("a")!.getAttribute("href")).toBe("/learn/english-idioms/lessons/L1#muc-1-spill-the-tea");
    expect(host.textContent).toContain("Lesson 1 · Rumours");
    await act(async () => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(push).toHaveBeenCalledWith("/learn/english-idioms/lessons/L1#muc-1-spill-the-tea");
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
    expect(host.textContent).toContain("Không thấy thành ngữ nào khớp");
    vi.stubGlobal("fetch", answer([], false));
    await type("zzzz");
    expect(host.textContent).toContain("Chưa tìm được");
  });
});
