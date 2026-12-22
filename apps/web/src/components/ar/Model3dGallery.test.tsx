// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n/client";
import { models3dOf } from "@/lib/ar/models3d";
import Model3dGallery from "./Model3dGallery";

const stage = vi.hoisted(() => ({ openViewer: vi.fn(), openOverlay: vi.fn() }));
vi.mock("./stage3d", () => stage);

const made: { key: string; act: ReturnType<typeof vi.fn>; turn: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[] = [];
let root: Root;
let box: HTMLDivElement;
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const press = async (label: string) => {
  act(() => Array.from(box.querySelectorAll("button")).find((b) => b.textContent === label)!.click());
  await flush();
};
const mount = async () => {
  act(() => root.render(<I18nProvider lang="en"><Model3dGallery slug="english-idioms" items={models3dOf("english-idioms")} prefix="/b" /></I18nProvider>));
  await flush();
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  made.length = 0;
  stage.openViewer.mockReset().mockImplementation((_canvas: HTMLCanvasElement, key: string) => {
    const viewer = { key, act: vi.fn(), turn: vi.fn(), dispose: vi.fn() };
    made.push(viewer);
    return viewer;
  });
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

describe("xem mô hình 3D trên trang", () => {
  it("mỗi lúc chỉ dựng một mô hình; đổi hình thì dọn hình cũ", async () => {
    await mount();
    expect(made.map((m) => m.key)).toEqual(["couch-potato"]);
    await press("a piece of cake");
    expect(made.map((m) => m.key)).toEqual(["couch-potato", "piece-of-cake"]);
    expect(made[0]!.dispose).toHaveBeenCalled();
    expect(box.querySelector("a")!.getAttribute("href")).toBe("/3d/english-idioms/piece-of-cake");
  });

  it("nút và bàn phím: cho cử động, xoay hai chiều", async () => {
    await mount();
    await press("Make it move");
    const key = (k: string) => act(() => void box.querySelector("canvas")!.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })));
    key("Enter");
    expect(made[0]!.act).toHaveBeenCalledTimes(2);
    key("ArrowRight");
    key("ArrowLeft");
    const [right, left] = made[0]!.turn.mock.calls.map(([a]) => a as number);
    expect(right).toBe(-left!);
  });

  it("máy không vẽ được 3D: dùng vòng quay dựng sẵn nếu có, không thì giữ ảnh chụp và bỏ nút", async () => {
    stage.openViewer.mockImplementation(() => {
      throw new Error("no webgl");
    });
    await mount();
    expect(box.querySelector("img")!.getAttribute("src")).toBe("/b/ar/english-idioms/3d/potato/00.webp");
    await press("a piece of cake");
    expect(box.querySelector("img")!.getAttribute("src")).toBe("/b/ar/english-idioms/3d/piece-of-cake.webp");
    expect(box.textContent).not.toContain("Make it move");
  });
});
