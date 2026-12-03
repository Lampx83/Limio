// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LessonEngagementTracker from "./LessonEngagementTracker";

/** Mốc xem từng video trong bài (data-watch-key) gửi kèm nhịp, để rời bài rồi quay lại không phải xem lại. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Beat = { videoPct: number; videoKeys?: Record<string, number> };

let root: Root;
let host: HTMLDivElement;
let bodies: Beat[];
const videos: HTMLVideoElement[] = [];

function watch(key: string | null, sec: number) {
  let v = videos.find((x) => x.getAttribute("data-watch-key") === key);
  if (!v) {
    v = document.createElement("video");
    if (key) v.setAttribute("data-watch-key", key);
    Object.defineProperty(v, "duration", { value: 100, configurable: true });
    document.body.appendChild(v);
    videos.push(v);
  }
  Object.defineProperty(v, "currentTime", { value: sec, configurable: true });
  act(() => {
    v.dispatchEvent(new Event("timeupdate"));
  });
}

const endSession = (): Beat => {
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
  });
  return bodies[bodies.length - 1]!;
};

beforeEach(() => {
  vi.useFakeTimers();
  bodies = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Beat);
      return new Response(null, { status: 204 });
    }),
  );
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: undefined });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root.render(<LessonEngagementTracker lessonId="lesson-1" />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  videos.splice(0).forEach((v) => v.remove());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("LessonEngagementTracker — mốc từng video", () => {
  it("gửi mốc cao nhất của từng video có đánh dấu; video không đánh dấu chỉ vào videoPct", () => {
    watch(null, 100);
    watch("a", 40);
    watch("a", 10); // tua lại không kéo mốc xuống
    watch("b", 85.4);
    const beat = endSession();
    expect(beat.videoPct).toBe(100);
    expect(beat.videoKeys).toEqual({ a: 40, b: 85 });
  });

  it("không có video đánh dấu thì không có trường videoKeys", () => {
    watch(null, 50);
    expect(endSession().videoKeys).toBeUndefined();
  });
});
