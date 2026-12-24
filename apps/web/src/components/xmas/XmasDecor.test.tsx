// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import XmasDecor from "./XmasDecor";

let root: Root;
let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** Chạy các khung hình cho tới giây `until`, trả về số giây đã chạy khi không còn khung nào chờ. */
function run(until: number): number {
  let now = 0;
  while (frames.length > 0 && now < until * 1000) {
    now += 50;
    frames.splice(0).forEach((f) => f(now));
  }
  return now / 1000;
}

describe("tuyết rơi", () => {
  it.each([
    ["máy tính", 1440],
    ["điện thoại", 390],
  ])("%s: tự dừng hẳn và cất khung vẽ, không vẽ mãi", (_ten, width) => {
    vi.stubGlobal("innerWidth", width);
    root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(<XmasDecor />));
    const canvas = document.querySelector<HTMLCanvasElement>("[data-xmas-snow]")!;
    expect(run(5)).toBe(5);
    expect(canvas.style.display).toBe("");
    run(120);
    expect(frames).toHaveLength(0);
    expect(canvas.style.display).toBe("none");
  });
});
