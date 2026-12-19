// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import QrZoom from "./QrZoom";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let arena: HTMLDivElement;
let root: Root;
const setFullscreen = (el: Element | null) => Object.defineProperty(document, "fullscreenElement", { configurable: true, value: el });

beforeEach(async () => {
  setFullscreen(null);
  arena = document.createElement("div");
  const host = document.createElement("div");
  arena.appendChild(host);
  document.body.appendChild(arena);
  root = createRoot(host);
  await act(async () => root.render(<QrZoom url="https://limio.vn/play/ABC123" code="ABC123"><i>qr</i></QrZoom>));
});
afterEach(() => {
  act(() => root.unmount());
  arena.remove();
  setFullscreen(null);
});
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const openIt = () => act(async () => document.querySelector<HTMLElement>('[aria-label="Phóng to mã QR"]')!.click());

describe("QrZoom", () => {
  it("bấm thì phóng to kèm mã và link; bấm nền hoặc Esc thì đóng", async () => {
    expect(dialog()).toBeNull();
    await openIt();
    expect(dialog()!.parentElement).toBe(document.body);
    expect(dialog()!.textContent).toContain("ABC123");
    expect(dialog()!.textContent).toContain("https://limio.vn/play/ABC123");
    await act(async () => dialog()!.click());
    expect(dialog()).toBeNull();
    await openIt();
    await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(dialog()).toBeNull();
  });

  it("đang toàn màn hình: popup nằm trong khung toàn màn hình; thoát ra thì chuyển về body", async () => {
    setFullscreen(arena);
    await openIt();
    expect(dialog()!.parentElement).toBe(arena);
    setFullscreen(null);
    await act(async () => { document.dispatchEvent(new Event("fullscreenchange")); });
    expect(dialog()!.parentElement).toBe(document.body);
  });
});
