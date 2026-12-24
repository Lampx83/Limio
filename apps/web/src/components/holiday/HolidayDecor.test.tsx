// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pathname = "/";
let loads = true;
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/script", () => ({
  default: function FakeScript({ src, onReady, strategy: _strategy, ...rest }: { src: string; onReady?: () => void; strategy: string }) {
    useEffect(() => {
      if (loads) onReady?.();
    }, [onReady]);
    return <i data-src={src} {...rest} />;
  },
}));

import HolidayDecor from "./HolidayDecor";

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  loads = true;
});

function at(path: string): HTMLElement[] {
  pathname = path;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<HolidayDecor />));
  return [...document.querySelectorAll<HTMLElement>("[data-src]")];
}

describe("HolidayDecor", () => {
  it("trang chủ: nạp bộ hình của Limio rồi tới tệp chung, bỏ Noel, giới hạn đúng trang", () => {
    const [art, main] = at("/");
    expect(art?.dataset.src).toBe("/le-hoi-rieng.js");
    expect(main?.dataset.src).toBe("/le-hoi.js");
    expect(main?.dataset.events).toBe("tet,8-3,2-9,trung-thu,20-11");
    const only = new RegExp(main?.dataset.only ?? "(?!)");
    expect(only.test("/")).toBe(true);
    expect(only.test("/learn/x/lessons/y")).toBe(false);
  });
  it("bộ hình của Limio chưa tải xong thì chưa nạp tệp chung, để không hiện kiểu mặc định", () => {
    loads = false;
    expect(at("/").map((s) => s.dataset.src)).toEqual(["/le-hoi-rieng.js"]);
  });
  it.each(["/learn/toan-10/lessons/abc", "/exam/ABC123", "/thi/x"])("%s: không tải gì", (p) => {
    expect(at(p)).toEqual([]);
  });
});
