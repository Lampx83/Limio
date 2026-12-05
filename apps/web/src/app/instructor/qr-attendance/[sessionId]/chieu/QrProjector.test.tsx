// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QR_CYCLE_SEC } from "@feedbackme/core-lms";
import { QR_CYCLE_MS } from "@/lib/qrAttendance";

const shown: string[] = [];
vi.mock("qrcode.react", () => ({
  QRCodeSVG: ({ value }: { value: string }) => {
    shown.push(value);
    return <svg data-testid="qr" data-value={value} />;
  },
}));

import QrProjector from "./QrProjector";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let served: unknown;
let offline = false;
const fetchMock = vi.fn(async () => {
  if (offline) throw new TypeError("network");
  return { ok: true, status: 200, json: async () => served };
});
const view = (over: Record<string, unknown> = {}) => ({
  phase: "open",
  sectionLabel: "Lớp K65A",
  meetingStartsAt: "2026-12-07T01:00:00.000Z",
  intakeRemainingMs: 192_000,
  code: { slot: 42, sig: "abc", remainingMs: 14_000 },
  counts: { roster: 52, present: 37, working: 6, toCheck: 2 },
  ...over,
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  offline = false;
  served = view();
  vi.stubGlobal("fetch", fetchMock);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const page = () => document.body.textContent ?? "";
const qr = () => document.body.querySelector('[data-testid="qr"]');
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

describe("QrProjector", () => {
  it("chu kỳ ở trình duyệt khớp máy chủ", () => {
    expect(QR_CYCLE_MS).toBe(QR_CYCLE_SEC * 1000);
  });

  it("hiện mã, đếm ngược và các con số, không hiện tên", async () => {
    await act(async () => root.render(<QrProjector sessionId="s1" />));
    expect(qr()!.getAttribute("data-value")).toBe(`${window.location.origin}/api/qr-attendance/enter?s=s1&t=42&k=abc`);
    expect(page()).toContain("đổi sau 14 giây");
    expect(page()).toContain("Đã có mặt 37/52 · Đang làm 6");
    expect(page()).toContain("Nên kiểm tra 2");
    expect(page()).toContain("còn nhận 3:12");
    await wait(2_000);
    expect(page()).toContain("đổi sau 12 giây");
  });

  it("mã hết hạn thì tải mã mới", async () => {
    served = view({ code: { slot: 42, sig: "abc", remainingMs: 1_000 } });
    await act(async () => root.render(<QrProjector sessionId="s1" />));
    served = view({ code: { slot: 43, sig: "def", remainingMs: 20_000 } });
    await wait(1_200);
    expect(qr()!.getAttribute("data-value")).toContain("t=43&k=def");
  });

  it("mất mạng quá một chu kỳ thì ẩn mã cũ và báo; có mạng lại thì hiện", async () => {
    await act(async () => root.render(<QrProjector sessionId="s1" />));
    offline = true;
    await wait(10_000);
    expect(qr()).not.toBeNull();
    await wait(12_000);
    expect(qr()).toBeNull();
    expect(page()).toContain("Mất kết nối");
    offline = false;
    await wait(4_000);
    expect(qr()).not.toBeNull();
    expect(page()).not.toContain("Mất kết nối");
  });

  it("chặng chỉ nhận bài nộp vẫn chiếu mã; đã kết thúc thì bỏ mã", async () => {
    served = view({ phase: "submit_only", intakeRemainingMs: 0 });
    await act(async () => root.render(<QrProjector sessionId="s1" />));
    expect(qr()).not.toBeNull();
    expect(page()).toContain("Chỉ nhận bài nộp");
    served = view({ phase: "ended", code: null, intakeRemainingMs: 0 });
    await wait(3_200);
    expect(qr()).toBeNull();
    expect(page()).toContain("Đã kết thúc");
  });
});
