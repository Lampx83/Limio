// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));

import LessonCompletionPrompt from "./LessonCompletionPrompt";

/** Hoàn thành bài theo Bài luyện (docs/tieu-chi/hoan-thanh-bai-theo-bai-luyen.md). */

const base = {
  requireVideoWatch: false,
  videoThresholdPct: 80,
  requireAllActivities: false,
  pendingActivityCount: 0,
  totalActivityCount: 0,
  requireScrollToEnd: false,
  requireListen: false,
  listenThresholdPct: 80,
};

let host: HTMLDivElement;
let root: Root;
let completeCalls: Array<{ url: string; body: unknown }>;

beforeEach(() => {
  completeCalls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      completeCalls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify({ courseCompleted: false }), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  // Cột mốc cuối trang: giả IntersectionObserver báo đã thấy ngay.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private cb: (e: Array<{ isIntersecting: boolean }>) => void) {}
      observe() {
        this.cb([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function render(autoComplete: Parameters<typeof LessonCompletionPrompt>[0]["autoComplete"], withSentinel = false) {
  if (withSentinel) {
    const s = document.createElement("div");
    s.id = "lesson-end-sentinel";
    document.body.appendChild(s);
  }
  await act(async () => {
    root.render(<LessonCompletionPrompt lessonId="l1" courseSlug="c" initiallyCompleted={false} autoComplete={autoComplete} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

const text = () => host.textContent ?? "";

describe("LessonCompletionPrompt — Bài luyện", () => {
  it("còn câu chưa kiểm tra: chưa gọi /complete, chip hiện 'Bài luyện 2/5' và thanh tiến độ 40%", async () => {
    await render({ ...base, requirePractice: true, practiceTotal: 5, practiceChecked: 2 });
    expect(completeCalls).toHaveLength(0);
    expect(text()).toContain("Bài luyện");
    expect(text()).toContain("2/5");
    expect(host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("40");
  });

  it("kiểm tra đủ mọi câu: tự hoàn thành một lần, lý do all_activities_completed", async () => {
    await render({ ...base, requirePractice: true, practiceTotal: 5, practiceChecked: 5 });
    expect(completeCalls).toHaveLength(1);
    expect(completeCalls[0]!.url).toContain("/api/lessons/l1/complete");
    expect(completeCalls[0]!.body).toEqual({ reason: "all_activities_completed" });
  });

  it("còn hoạt động chưa nộp thì cả hai điều kiện phải đủ mới hoàn thành", async () => {
    await render({ ...base, requirePractice: true, practiceTotal: 3, practiceChecked: 3, requireAllActivities: true, pendingActivityCount: 1, totalActivityCount: 2 });
    expect(completeCalls).toHaveLength(0);
  });

  it("không hồi quy: bài không có Bài luyện vẫn xong khi cuộn hết trang (scrolled_to_end)", async () => {
    await render({ ...base, requireScrollToEnd: true }, true);
    expect(completeCalls).toHaveLength(1);
    expect(completeCalls[0]!.body).toEqual({ reason: "scrolled_to_end" });
    document.getElementById("lesson-end-sentinel")?.remove();
  });

  it("bài có Bài luyện chưa đủ: cuộn tới cuối trang không làm bài xong (máy chủ đã bỏ điều kiện cuộn, chỉ còn Bài luyện)", async () => {
    await render({ ...base, requirePractice: true, practiceTotal: 2, practiceChecked: 1, requireScrollToEnd: false }, true);
    expect(completeCalls).toHaveLength(0);
    document.getElementById("lesson-end-sentinel")?.remove();
  });
});

/** Lỗi 03/12/2026: xem hết video, rời bài rồi quay lại thì bảng báo 0% dù máy chủ đã lưu 100% (LessonEngagement.maxVideoPct). */
describe("LessonCompletionPrompt — video đã xem từ lượt trước", () => {
  const video = { ...base, requireVideoWatch: true, requireAllActivities: true, totalActivityCount: 1 };

  it("máy chủ đã ghi 100% và hoạt động đã xong: mở lại bài là hoàn thành, không bắt xem lại video", async () => {
    await render({ ...video, initialVideoPct: 100 });
    expect(completeCalls).toHaveLength(1);
    expect(completeCalls[0]!.body).toEqual({ reason: "watched_threshold" });
  });

  it("đã xem 40% (ngưỡng 80%) và còn hoạt động: chip hiện 40%/80%, thanh tiến độ 25%, chưa gọi /complete", async () => {
    await render({ ...video, initialVideoPct: 40, pendingActivityCount: 1 });
    expect(completeCalls).toHaveLength(0);
    expect(text()).toContain("40%/80%");
    expect(host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("25");
  });
});

describe("LessonCompletionPrompt — phải xem đủ từng video trong bài", () => {
  const required = (initial: [number, number] = [0, 0]) => ({
    ...base,
    requireVideoWatch: true,
    requiredVideoKeys: [{ key: "a", initialPct: initial[0] }, { key: "b", initialPct: initial[1] }],
  });
  const videos: HTMLVideoElement[] = [];
  const addVideo = (key?: string) => {
    const v = document.createElement("video");
    if (key) v.setAttribute("data-watch-key", key);
    Object.defineProperty(v, "duration", { value: 100, configurable: true });
    document.body.appendChild(v);
    videos.push(v);
    return v;
  };
  const watch = async (v: HTMLVideoElement, sec: number) => {
    await act(async () => {
      Object.defineProperty(v, "currentTime", { value: sec, configurable: true });
      v.dispatchEvent(new Event("timeupdate"));
      await Promise.resolve();
    });
  };
  afterEach(() => videos.splice(0).forEach((v) => v.remove()));

  it("xem hết video mở đầu (không đánh dấu) không tính; xem một trong hai chưa đủ, chip hiện 1/2", async () => {
    await render(required());
    const intro = addVideo();
    const a = addVideo("a"); // thêm SAU khi dựng: bài văn bản dựng video muộn
    await watch(intro, 100);
    expect(text()).toContain("0/2");
    await watch(a, 90);
    expect(text()).toContain("1/2");
    expect(completeCalls).toHaveLength(0);
  });

  it("xem đủ cả hai thì gọi /complete", async () => {
    await render(required());
    await watch(addVideo("a"), 85);
    await watch(addVideo("b"), 80);
    expect(completeCalls).toHaveLength(1);
  });

  it("video đã xem từ lượt trước được tính", async () => {
    await render(required([95, 40]));
    expect(text()).toContain("1/2");
    await watch(addVideo("b"), 82);
    expect(completeCalls).toHaveLength(1);
  });
});

describe("LessonCompletionPrompt — thanh tiến độ ở đáy bài", () => {
  const videos = { ...base, requireVideoWatch: true, requiredVideoKeys: [{ key: "k-a", initialPct: 100 }, { key: "k-b", initialPct: 0 }] };
  const mountInline = async () => {
    await act(async () => {
      root.render(<LessonCompletionPrompt lessonId="l1" courseSlug="c" initiallyCompleted={false} inline autoComplete={videos} />);
    });
  };

  it("có ô ở thanh đáy thì tiến độ hiện ở đó, không nằm lại đầu bài", async () => {
    const slot = document.createElement("div");
    slot.id = "lesson-progress-slot";
    document.body.appendChild(slot);
    await mountInline();
    expect(slot.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("50");
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    slot.remove();
  });

  it("bấm việc chưa xong thì cuộn tới video còn thiếu", async () => {
    const slot = document.createElement("div");
    slot.id = "lesson-progress-slot";
    const video = document.createElement("video");
    video.setAttribute("data-watch-key", "k-b");
    const scroll = vi.fn();
    video.scrollIntoView = scroll;
    document.body.append(video, slot);
    await mountInline();
    const todo = slot.querySelector<HTMLButtonElement>('button[data-todo="video"]')!;
    expect(todo.textContent).toContain("1/2");
    await act(async () => { todo.click(); });
    expect(scroll).toHaveBeenCalled();
    slot.remove();
    video.remove();
  });

  it("không có ô ở đáy (bài ngoài khung) thì vẫn hiện tại chỗ", async () => {
    await mountInline();
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
  });
});

describe("LessonCompletionPrompt — bài đã hoàn thành mà sau đó có bài mới", () => {
  const mountDone = async (pending: number, inline = true) => {
    await act(async () => {
      root.render(<LessonCompletionPrompt lessonId="l1" courseSlug="c" initiallyCompleted inline={inline} autoComplete={{ ...base, requireAllActivities: true, totalActivityCount: 1, pendingActivityCount: pending }} />);
    });
  };
  const withSlot = () => {
    const slot = document.createElement("div");
    slot.id = "lesson-progress-slot";
    const tab = document.createElement("button");
    tab.setAttribute("data-lesson-tab", "tasks");
    tab.scrollIntoView = vi.fn();
    document.body.append(tab, slot);
    return { slot, tab, remove: () => { slot.remove(); tab.remove(); } };
  };

  it("vẫn giữ 100% nhưng báo còn bài chưa làm, bấm thì tới chỗ làm; không gọi /complete lần nữa", async () => {
    const { slot, tab, remove } = withSlot();
    await mountDone(1);
    expect(slot.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("100");
    const todo = slot.querySelector<HTMLButtonElement>('button[data-todo="activities"]')!;
    expect(todo.textContent).toContain("Còn bài chưa làm");
    expect(todo.textContent).toContain("1");
    expect(todo.title).not.toContain("Để hoàn thành bài");
    await act(async () => { todo.click(); });
    expect(tab.scrollIntoView).toHaveBeenCalled();
    expect(completeCalls).toHaveLength(0);
    remove();
  });

  it("đã làm hết thì chỉ còn thanh tiến độ", async () => {
    const { slot, remove } = withSlot();
    await mountDone(0);
    expect(slot.querySelector("button")).toBeNull();
    remove();
  });

  it("bài ngoài khung cũng được báo", async () => {
    await mountDone(1, false);
    expect(host.querySelector('button[data-todo="activities"]')).not.toBeNull();
  });
});
