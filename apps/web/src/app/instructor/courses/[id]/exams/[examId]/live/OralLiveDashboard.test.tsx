// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OralLiveDashboard, { type OralAttemptLive } from "./OralLiveDashboard";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date("2026-12-29T03:00:00Z").getTime();
const attempt = (attemptId: string, userName: string, extra: Partial<OralAttemptLive> = {}): OralAttemptLive => ({
  attemptId,
  userName,
  status: "in_progress",
  startedAt: NOW - 480_000,
  expiresAt: NOW + 120_000,
  submittedAt: null,
  questionsAsked: 3,
  totalQuestions: 0,
  incidentCount: 0,
  lastSeenAt: NOW,
  ...extra,
});

class FakeEventSource {
  static last: FakeEventSource;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  constructor() {
    FakeEventSource.last = this;
  }
  close() {}
}

const bodies: unknown[] = [];
let reply: { status: number; body: unknown };
let host: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  bodies.length = 0;
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.stubGlobal("confirm", vi.fn(() => true));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(reply.body), { status: reply.status });
    }),
  );
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () =>
    root.render(
      <OralLiveDashboard
        courseId="c1"
        examId="e1"
        initial={[
          attempt("a1", "An Nguyễn"),
          attempt("a2", "Bình Trần", { startedAt: NOW - 470_000, expiresAt: NOW + 130_000 }),
          attempt("a3", "Chi Lê", { status: "submitted", submittedAt: NOW, startedAt: NOW - 460_000 }),
        ]}
      />,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const card = (name: string) => [...host.querySelectorAll("li")].find((li) => li.textContent?.includes(name))!;
const button = (scope: Element, text: string) =>
  [...scope.querySelectorAll("button")].find((b) => b.textContent === text);
const click = (b: HTMLButtonElement) => act(async () => void b.click());

describe("OralLiveDashboard — cộng giờ", () => {
  it("cộng cho một sinh viên và đồng hồ trên thẻ tăng theo", async () => {
    reply = { status: 200, body: { extended: [{ attemptId: "a1", expiresAt: NOW + 420_000 }] } };

    await click(button(card("An Nguyễn"), "+5p")!);

    expect(bodies).toEqual([{ attemptId: "a1", minutes: 5 }]);
    expect(card("An Nguyễn").textContent).toContain("07:00");
    expect(card("Bình Trần").textContent).toContain("02:10");
    expect(host.textContent).toContain("Đã cộng 5 phút cho An Nguyễn.");
  });

  it("cộng cho cả lớp đang thi", async () => {
    reply = {
      status: 200,
      body: {
        extended: [
          { attemptId: "a1", expiresAt: NOW + 240_000 },
          { attemptId: "a2", expiresAt: NOW + 250_000 },
        ],
      },
    };

    expect(host.textContent).toContain("Cộng giờ cho cả lớp đang thi (2)");
    await click(button(host, "+2 phút")!);

    expect(bodies).toEqual([{ all: true, minutes: 2 }]);
    expect(card("An Nguyễn").textContent).toContain("04:00");
    expect(card("Bình Trần").textContent).toContain("04:10");
    expect(host.textContent).toContain("Đã cộng 2 phút cho 2 sinh viên.");
  });

  it("lượt đã nộp không có nút; bấm Huỷ ở hộp xác nhận thì không gửi", async () => {
    expect(button(card("Chi Lê"), "+5p")).toBeUndefined();

    vi.stubGlobal("confirm", vi.fn(() => false));
    await click(button(card("An Nguyễn"), "+10p")!);
    expect(bodies).toEqual([]);
  });

  it("máy chủ từ chối thì báo lý do", async () => {
    reply = { status: 409, body: { error: "attempt_not_in_progress" } };

    await click(button(card("An Nguyễn"), "+5p")!);

    expect(host.textContent).toContain("Không cộng được: sinh viên đã nộp hoặc đã hết giờ.");
  });

  it("nhận hạn mới từ luồng Live (giảng viên khác cộng giờ)", async () => {
    await act(async () =>
      FakeEventSource.last.onmessage!({
        data: JSON.stringify({ type: "attempt.extended", attemptId: "a1", newExpiresAt: NOW + 720_000 }),
      }),
    );

    expect(card("An Nguyễn").textContent).toContain("12:00");
  });
});
