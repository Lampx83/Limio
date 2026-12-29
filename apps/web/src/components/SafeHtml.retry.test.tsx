// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ load: vi.fn(), math: vi.fn() }));
vi.mock("@/lib/domPurifyLoader", () => ({ loadDomPurify: m.load }));
vi.mock("@/lib/mathRender", () => ({ renderMath: m.math }));

import SafeHtml from "./SafeHtml";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let box: HTMLDivElement;
const purify = { sanitize: (h: string) => h.replace(/<script.*?<\/script>/g, "") };
const DE = "<p>Nghiệm của <b>phương trình</b> là:</p><script>1</script>";

beforeEach(() => {
  vi.useFakeTimers();
  m.load.mockReset();
  m.math.mockReset().mockImplementation(async (h: string) => h);
  box = document.createElement("div");
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe("SafeHtml khi mạng chập chờn", () => {
  it("bộ làm sạch tải hỏng: vẫn hiện chữ của đề, rồi tự tải lại và hiện đủ định dạng", async () => {
    m.load.mockRejectedValueOnce(new Error("ChunkLoadError")).mockResolvedValue(purify);
    await act(async () => root.render(<SafeHtml html={DE} />));
    expect(box.textContent).toContain("Nghiệm của phương trình là:");
    expect(box.querySelector("script")).toBeNull();
    expect(box.querySelector("b")).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_000)));
    expect(box.querySelector("b")?.textContent).toBe("phương trình");
  });

  it("có mạng lại thì tải ngay, không đợi hết giờ chờ", async () => {
    m.load.mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockResolvedValue(purify);
    await act(async () => root.render(<SafeHtml html={DE} />));
    await act(async () => void (await vi.advanceTimersByTimeAsync(4_000)));
    expect(box.querySelector("b")).toBeNull();
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(box.querySelector("b")).not.toBeNull();
  });

  it("bộ dựng công thức tải hỏng: vẫn hiện đề đã làm sạch", async () => {
    m.load.mockResolvedValue(purify);
    m.math.mockRejectedValue(new Error("ChunkLoadError"));
    await act(async () => root.render(<SafeHtml html={DE} />));
    expect(box.querySelector("b")?.textContent).toBe("phương trình");
  });

  it("gỡ khỏi trang thì thôi tải lại", async () => {
    m.load.mockRejectedValue(new Error("x"));
    await act(async () => root.render(<SafeHtml html={DE} />));
    const n = m.load.mock.calls.length;
    await act(async () => root.render(null));
    await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    expect(m.load.mock.calls.length).toBe(n);
  });
});
