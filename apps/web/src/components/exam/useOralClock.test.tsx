// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOralClock } from "./useOralClock";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let server = { durationSec: 600, offline: false };
const calls: { url: string; method: string }[] = [];
let clock: ReturnType<typeof useOralClock>;
const onExtended = vi.fn();
let root: Root;

function Probe({ disabled }: { disabled?: boolean }) {
  clock = useOralClock({ attemptId: "a1", initialDurationSec: 600, disabled, onExtended });
  return null;
}

async function mount(disabled?: boolean) {
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe disabled={disabled} />));
}
const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  server = { durationSec: 600, offline: false };
  calls.length = 0;
  onExtended.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET" });
      if (server.offline) throw new Error("offline");
      return new Response(JSON.stringify({ ok: true, durationSec: server.durationSec }));
    }),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("useOralClock", () => {
  it("nhận giờ mới qua nhịp tim, báo số phút được cộng rồi tự ẩn", async () => {
    await mount();
    expect(clock.durationSec).toBe(600);

    server.durationSec = 900;
    await tick(10_000);

    expect(clock.durationSec).toBe(900);
    expect(clock.addedMinutes).toBe(5);
    expect(onExtended).toHaveBeenCalledTimes(1);

    await tick(10_000);
    expect(clock.addedMinutes).toBeNull();
    expect(onExtended).toHaveBeenCalledTimes(1);
  });

  it("refresh trả true khi hạn đã được nới, false khi không", async () => {
    await mount();
    let extended = true;
    await act(async () => void (extended = await clock.refresh()));
    expect(extended).toBe(false);

    server.durationSec = 720;
    await act(async () => void (extended = await clock.refresh()));
    expect(extended).toBe(true);
    expect(clock.durationSec).toBe(720);
  });

  it("refresh trả false khi mất mạng", async () => {
    await mount();
    server.offline = true;
    let extended = true;
    await act(async () => void (extended = await clock.refresh()));
    expect(extended).toBe(false);
    expect(clock.durationSec).toBe(600);
  });

  it("bản thử: không gọi máy chủ", async () => {
    await mount(true);
    await tick(30_000);
    let extended = true;
    await act(async () => void (extended = await clock.refresh()));
    expect(extended).toBe(false);
    expect(calls).toHaveLength(0);
    expect(clock.durationSec).toBe(600);
  });
});
