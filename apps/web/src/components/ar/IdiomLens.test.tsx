// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n/client";
import IdiomLens, { type LensLesson } from "./IdiomLens";
import type { ArPose, StartEngine } from "./engine";

const stage = vi.hoisted(() => ({ openOverlay: vi.fn(), openViewer: vi.fn() }));
vi.mock("./stage3d", () => stage);

const LESSONS: LensLesson[] = [
  {
    lessonId: "l1",
    title: "Lesson 1",
    mind: "/ar/english-idioms/l1.mind",
    cards: [
      { itemId: "i1", term: "couch potato", meaning: "someone who watches too much TV", film: { src: "/api/lesson-media/videos/f.mp4" } },
      { itemId: "i2", term: "lend a hand", meaning: "to help someone", example: "Can you lend me a hand?", audioUrl: "/api/lesson-media/audio/a.mp3" },
      null,
    ],
  },
  { lessonId: "l3", title: "Lesson 3", mind: "/ar/english-idioms/l3.mind", cards: [{ itemId: "i4", term: "couch potato", meaning: "m", film: { src: "/api/lesson-media/videos/f.mp4" }, spin: { base: "/ar/english-idioms/3d/potato", frames: 48, ext: "webp" } }] },
  {
    lessonId: "l4",
    title: "Lesson 4",
    mind: "/ar/english-idioms/l4.mind",
    cards: [
      { itemId: "i5", term: "a piece of cake", meaning: "m", film: { src: "/api/lesson-media/videos/c.mp4" }, model: "piece-of-cake" },
      { itemId: "i6", term: "couch potato", meaning: "m", model: "couch-potato", spin: { base: "/ar/english-idioms/3d/potato", frames: 48, ext: "webp" } },
      { itemId: "i5", term: "a piece of cake", meaning: "m", film: { src: "/api/lesson-media/videos/c.mp4" }, model: "piece-of-cake" },
    ],
  },
  { lessonId: "l2", title: "Lesson 2", mind: "/ar/english-idioms/l2.mind", cards: [{ itemId: "i3", term: "learn by heart", meaning: "to memorise" }] },
];

const pose: ArPose = { quad: [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 325 }, { x: 100, y: 325 }], inputWidth: 640, inputHeight: 480, markerWidth: 400, markerHeight: 225, world: Array(16).fill(0), projection: Array(16).fill(0) };

function fakeEngine() {
  const runs: { mind: string; onPose: (i: number, p: ArPose | null) => void; stop: ReturnType<typeof vi.fn> }[] = [];
  const start = vi.fn<StartEngine>(async ({ mind, onPose }) => {
    const run = { mind, onPose, stop: vi.fn() };
    runs.push(run);
    return { stop: run.stop };
  });
  return { start, runs };
}

let root: Root | null = null;
let box: HTMLDivElement;
const mount = (start: StartEngine) => {
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
  act(() => root!.render(
    <I18nProvider lang="en">
      <IdiomLens courseId="c1" lessons={LESSONS} start={start} />
    </I18nProvider>,
  ));
};
const unmount = () => {
  if (root) act(() => root!.unmount());
  root = null;
  box?.remove();
};
const button = (label: string) => Array.from(box.querySelectorAll("button")).find((b) => b.textContent === label);
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const press = async (label: string) => {
  act(() => button(label)!.click());
  await flush();
};
const alertText = () => box.querySelector('[role="alert"]')?.textContent ?? "";
const open = async (e: ReturnType<typeof fakeEngine>) => {
  await press("Turn on camera");
  expect(button("Turn off camera")).toBeTruthy();
  return e.runs.at(-1)!;
};
const film = () => document.querySelector<HTMLVideoElement>("video[data-ar-film]")!;
const overlay = () => document.querySelector<HTMLElement>("[data-ar-overlay]")!;

let posts: { url: string; body: unknown }[] = [];
const overlays: { key: string; place: ReturnType<typeof vi.fn>; act: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[] = [];
const modelCanvas = () => document.querySelector<HTMLCanvasElement>("canvas[data-ar-model]");
beforeEach(() => {
  overlays.length = 0;
  stage.openOverlay.mockReset().mockImplementation((_canvas: HTMLCanvasElement, key: string) => {
    const made = { key, place: vi.fn(), act: vi.fn(), dispose: vi.fn() };
    overlays.push(made);
    return made;
  });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    posts.push({ url, body: JSON.parse(String(init?.body ?? "null")) });
    return { ok: true };
  }));
  HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 480 });
});
afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
});

describe("ống kính thành ngữ (AR)", () => {
  it("chưa bấm thì không đụng tới camera", () => {
    const e = fakeEngine();
    mount(e.start);
    expect(e.start).not.toHaveBeenCalled();
    expect(button("Lesson 2")).toBeTruthy();
  });

  it("người dùng chặn camera: nói cách cho phép; máy không dùng được: nói là không mở được", async () => {
    const blocked = vi.fn<StartEngine>(async () => Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" })));
    mount(blocked);
    await press("Turn on camera");
    expect(alertText()).toContain("Allow camera access");
    unmount();
    mount(vi.fn<StartEngine>(async () => Promise.reject(new Error("boom"))));
    await press("Turn on camera");
    expect(alertText()).toContain("could not start");
  });

  it("thấy tranh có phim: phim đè lên tranh, tắt tiếng, tự chạy; nút bật tiếng", async () => {
    const e = fakeEngine();
    mount(e.start);
    const run = await open(e);
    expect(run.mind).toBe("/ar/english-idioms/l1.mind");
    act(() => run.onPose(0, pose));
    expect(film().getAttribute("src")).toBe("/api/lesson-media/videos/f.mp4");
    expect(film().muted).toBe(true);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(overlay().hidden).toBe(false);
    expect(overlay().style.transform).toContain("matrix3d(");
    await press("Sound on");
    expect(film().muted).toBe(false);
  });

  it("tranh có nhân vật 3D: củ khoai xoay ngay trên tranh, phim không chạy", async () => {
    const e = fakeEngine();
    mount(e.start);
    await press("Lesson 3");
    const run = await open(e);
    expect(run.mind).toBe("/ar/english-idioms/l3.mind");
    act(() => run.onPose(0, pose));
    const spin = document.querySelector<HTMLImageElement>("img[data-ar-spin]")!;
    expect(spin.getAttribute("src")).toBe("/ar/english-idioms/3d/potato/00.webp");
    expect(film().hidden).toBe(true);
    expect(film().getAttribute("src")).toBeNull();
    expect(button("Sound on")).toBeUndefined();
    expect(overlay().hidden).toBe(false);
  });

  const openLesson4 = async () => {
    const e = fakeEngine();
    mount(e.start);
    await press("Lesson 4");
    return open(e);
  };

  it("tranh có mô hình 3D: mô hình đứng trên tranh theo từng vị trí, phim không chạy, bấm thì cử động", async () => {
    const run = await openLesson4();
    act(() => run.onPose(0, pose));
    await flush();
    expect(modelCanvas()?.dataset.arModel).toBe("piece-of-cake");
    expect(modelCanvas()?.hidden).toBe(false);
    expect(overlays[0]!.place).toHaveBeenLastCalledWith(pose);
    expect(overlay().hidden).toBe(true);
    expect(film().getAttribute("src")).toBeNull();
    const moved = { ...pose, inputWidth: 800 };
    act(() => run.onPose(0, moved));
    expect(overlays[0]!.place).toHaveBeenLastCalledWith(moved);
    await press("Make it move");
    expect(overlays[0]!.act).toHaveBeenCalledTimes(1);
    act(() => run.onPose(0, null));
    expect(overlays[0]!.place).toHaveBeenLastCalledWith(null);
    expect(modelCanvas()?.hidden).toBe(true);
  });

  it("tranh có cả mô hình lẫn phim: đổi sang phim rồi đổi lại được; mô hình cũ được dọn", async () => {
    const run = await openLesson4();
    act(() => run.onPose(0, pose));
    await flush();
    await press("Watch the film");
    expect(modelCanvas()).toBeNull();
    expect(overlays[0]!.dispose).toHaveBeenCalled();
    expect(film().getAttribute("src")).toBe("/api/lesson-media/videos/c.mp4");
    expect(film().hidden).toBe(false);
    expect(button("Sound on")).toBeTruthy();
    await press("See the 3D model");
    expect(overlays).toHaveLength(2);
    expect(film().getAttribute("src")).toBeNull();
  });

  it("đang xem phim, mất dấu rồi thấy tranh thì phim chạy tiếp; sang thành ngữ khác thì về lại 3D", async () => {
    const run = await openLesson4();
    act(() => run.onPose(0, pose));
    await flush();
    await press("Watch the film");
    const played = vi.mocked(HTMLMediaElement.prototype.play);
    act(() => run.onPose(0, null));
    played.mockClear();
    act(() => run.onPose(0, pose));
    expect(played).toHaveBeenCalled();
    act(() => run.onPose(1, pose));
    await flush();
    expect(modelCanvas()?.dataset.arModel).toBe("couch-potato");
    expect(button("Watch the film")).toBeUndefined();
  });

  it("máy không vẽ được 3D: có vòng quay dựng sẵn thì dùng, không thì chiếu phim", async () => {
    stage.openOverlay.mockImplementation(() => {
      throw new Error("no webgl");
    });
    const run = await openLesson4();
    act(() => run.onPose(1, pose));
    await flush();
    expect(modelCanvas()).toBeNull();
    expect(document.querySelector("img[data-ar-spin]")).toBeTruthy();
    act(() => run.onPose(0, pose));
    await flush();
    expect(film().getAttribute("src")).toBe("/api/lesson-media/videos/c.mp4");
    expect(overlay().hidden).toBe(false);
    expect(button("See the 3D model")).toBeUndefined();
  });

  it("tắt camera thì dọn mô hình 3D", async () => {
    const run = await openLesson4();
    act(() => run.onPose(0, pose));
    await flush();
    await press("Turn off camera");
    expect(overlays[0]!.dispose).toHaveBeenCalled();
    expect(modelCanvas()).toBeNull();
  });

  it("thấy tranh chưa có phim: thẻ nghĩa trên tranh và nút nghe", async () => {
    const e = fakeEngine();
    mount(e.start);
    const run = await open(e);
    act(() => run.onPose(1, pose));
    expect(overlay().textContent).toContain("lend a hand");
    expect(overlay().textContent).toContain("to help someone");
    expect(film().hidden).toBe(true);
    const played = vi.mocked(HTMLMediaElement.prototype.play);
    played.mockClear();
    await press("Hear it");
    expect(played).toHaveBeenCalled();
  });

  it("mất tranh: che lớp đè, dừng phim, vẫn giữ nghĩa ở dưới", async () => {
    const e = fakeEngine();
    mount(e.start);
    const run = await open(e);
    act(() => run.onPose(0, pose));
    act(() => run.onPose(0, null));
    expect(overlay().hidden).toBe(true);
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(box.querySelector('[data-testid="ar-panel"]')!.textContent).toContain("couch potato");
    act(() => run.onPose(0, pose));
    expect(overlay().hidden).toBe(false);
  });

  it("mỗi thành ngữ tìm thấy được ghi một lần trong buổi; tranh không có thẻ thì bỏ qua", async () => {
    const e = fakeEngine();
    mount(e.start);
    const run = await open(e);
    act(() => run.onPose(0, pose));
    act(() => run.onPose(0, pose));
    act(() => run.onPose(0, null));
    act(() => run.onPose(0, pose));
    act(() => run.onPose(2, pose));
    expect(posts).toEqual([{ url: "/api/courses/c1/ar/found", body: { lessonId: "l1", itemId: "i1", film: true } }]);
  });

  it("tắt camera, đổi bài, rời trang đều dừng bộ nhận diện cũ", async () => {
    const e = fakeEngine();
    mount(e.start);
    const first = await open(e);
    await press("Lesson 2");
    expect(e.runs).toHaveLength(2);
    expect(first.stop).toHaveBeenCalled();
    expect(e.runs[1]!.mind).toBe("/ar/english-idioms/l2.mind");
    await press("Turn off camera");
    expect(e.runs[1]!.stop).toHaveBeenCalled();
    const second = await open(e);
    unmount();
    expect(second.stop).toHaveBeenCalled();
  });

  it("camera mở xong sau khi đã rời trang thì tắt ngay", async () => {
    let ready: (v: { stop: () => void }) => void = () => undefined;
    const stop = vi.fn();
    mount(vi.fn<StartEngine>(() => new Promise((r) => (ready = r))));
    await press("Turn on camera");
    unmount();
    await act(async () => ready({ stop }));
    expect(stop).toHaveBeenCalled();
  });
});
