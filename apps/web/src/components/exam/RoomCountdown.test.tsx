// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RoomCountdown from "./RoomCountdown";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const START = new Date("2026-12-29T03:00:00Z").getTime();
const onExpire = vi.fn();
let host: HTMLDivElement;
let root: Root;

const render = (totalSec: number) =>
  act(async () =>
    root.render(
      <RoomCountdown deadlineEpoch={START + totalSec * 1000} clockSkewMs={0} totalSec={totalSec} onExpire={onExpire} />,
    ),
  );
const tick = (sec: number) => act(async () => void (await vi.advanceTimersByTimeAsync(sec * 1000)));
const toast = () => host.querySelector('[role="status"]')?.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  onExpire.mockClear();
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe("RoomCountdown khi được cộng giờ", () => {
  it("báo lại mốc 2 phút theo hạn mới và chỉ hết giờ ở hạn mới", async () => {
    await render(600);
    await tick(480);
    expect(toast()).toContain("Còn 2 phút");
    await tick(60); // còn 1 phút

    await render(900); // cộng 5 phút: còn 6 phút
    await tick(10);
    expect(toast()).toBe("");

    await tick(230); // còn 2 phút
    expect(toast()).toContain("Còn 2 phút");
    expect(onExpire).not.toHaveBeenCalled();

    await tick(121);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});
