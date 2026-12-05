// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QrPreparation } from "@feedbackme/core-lms";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

import OpenQrForm from "./OpenQrForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const prep = (over: Partial<QrPreparation> = {}): QrPreparation => ({
  section: { id: "sec1", name: "Lớp A", label: "Lớp A", courseId: "c1", courseTitle: "Khoá", isDefault: false },
  choice: { kind: "adhoc", scheduled: false },
  runningSessionId: null,
  banks: [{ id: "b1", name: "Ngân hàng 1", questionCount: 2 }],
  ...over,
});

const fetchMock = vi.fn(async (url: string, init?: RequestInit) => ({
  ok: true,
  status: 200,
  json: async () =>
    init?.method === "POST"
      ? { sessionId: "s9", meetingId: "m9" }
      : [
          { id: "q1", type: "mcq", prompt: "Câu một" },
          { id: "q2", type: "mcq", prompt: "Câu hai" },
        ],
}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  push.mockClear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const render = (p: QrPreparation, initialMeetingId?: string) =>
  act(async () => root.render(<OpenQrForm prep={p} initialMeetingId={initialMeetingId} />));
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text)!;
const click = (el: Element) => act(async () => (el as HTMLElement).click());
async function type(el: Element, value: string) {
  const proto = Object.getPrototypeOf(el);
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
}
const sentBody = () => JSON.parse(fetchMock.mock.calls.find((c) => c[1]?.method === "POST")![1]!.body as string);

describe("OpenQrForm", () => {
  it("giờ không có buổi: gõ câu hỏi nhanh rồi mở với cài đặt mặc định", async () => {
    await render(prep());
    expect(button("Mở điểm danh").disabled).toBe(true);
    expect(host.querySelector<HTMLInputElement>('input[name="adhocDurationMin"]')!.value).toBe("150");

    await click(button("+ Gõ câu hỏi nhanh"));
    await type(host.querySelector('textarea[name="quickPrompt"]')!, "2 + 2 = ?");
    const options = host.querySelectorAll('input[name="optionLabel"]');
    await type(options[0]!, "4");
    await type(options[1]!, "5");
    await click(host.querySelector('input[aria-label="Đáp án đúng 1"]')!);
    expect(host.querySelector<HTMLInputElement>('input[name="durationSec"]')!.placeholder).toBe("30");
    await click(button("Mở điểm danh"));

    expect(fetchMock.mock.calls[0]![0]).toContain("/api/qr-attendance/sessions");
    expect(sentBody()).toEqual({
      sectionId: "sec1",
      adhocDurationMin: 150,
      bankQuestionIds: [],
      quickQuestions: [{ kind: "single", prompt: "2 + 2 = ?", options: [{ label: "4", isCorrect: true }, { label: "5", isCorrect: false }] }],
      settings: { intakeMin: 5, minCorrect: 0, requireRescan: false },
    });
    expect(push).toHaveBeenCalledWith("/instructor/qr-attendance/s9");
  });

  it("câu gõ nhanh chưa chọn đáp án đúng thì báo, không gửi", async () => {
    await render(prep());
    await click(button("+ Gõ câu hỏi nhanh"));
    await type(host.querySelector('textarea[name="quickPrompt"]')!, "Câu?");
    const options = host.querySelectorAll('input[name="optionLabel"]');
    await type(options[0]!, "a");
    await type(options[1]!, "b");
    await click(button("Mở điểm danh"));
    expect(host.textContent).toContain("Câu gõ nhanh 1: chọn đáp án đúng.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("chọn sẵn buổi theo ?buoi= và gửi câu chọn từ ngân hàng", async () => {
    const meetings = [
      { id: "m1", seq: 1, startsAt: "2026-12-07T01:00:00.000Z", endsAt: "2026-12-07T03:00:00.000Z", adhoc: false },
      { id: "m2", seq: null, startsAt: "2026-12-07T01:30:00.000Z", endsAt: "2026-12-07T04:00:00.000Z", adhoc: true },
    ];
    await render(prep({ choice: { kind: "meetings", meetings } }), "m2");
    expect(host.querySelector<HTMLInputElement>('input[value="m2"]')!.checked).toBe(true);
    expect(host.querySelector('input[name="adhocDurationMin"]')).toBeNull();

    await type(host.querySelector('select[name="bankId"]')!, "b1");
    expect(fetchMock.mock.calls[0]![0]).toContain("/api/qr-attendance/bank-questions?sectionId=sec1&bankId=b1");
    await click(host.querySelector('input[aria-label="Chọn câu: Câu hai"]')!);
    await click(host.querySelector('input[name="requireRescan"]')!);
    await click(button("Mở điểm danh"));

    expect(sentBody()).toEqual({
      sectionId: "sec1",
      meetingId: "m2",
      bankQuestionIds: ["q2"],
      quickQuestions: [],
      settings: { intakeMin: 5, minCorrect: 0, requireRescan: true },
    });
    expect(host.textContent).toContain("Quét lại mã khi nộp");
  });

  it("lớp đã đặt lịch mà giờ này không có buổi: vẫn mở được, có báo là sẽ tạo buổi riêng và lối tới lịch dạy", async () => {
    await render(prep({ choice: { kind: "adhoc", scheduled: true } }));
    const warning = host.querySelector(".banner-warning")!;
    expect(warning.textContent).toContain("Giờ này không trùng buổi nào trong lịch của lớp");
    expect(warning.textContent).toContain("không tính vào số buổi của lịch");
    expect(host.querySelector('a[href="/instructor/courses/c1/sections/sec1?tab=lich-day"]')).not.toBeNull();
    expect(host.querySelector('input[name="adhocDurationMin"]')).not.toBeNull();
    expect(button("Mở điểm danh")).toBeDefined();
  });

  it("lớp chưa đặt lịch thì không có cảnh báo nào", async () => {
    await render(prep({ choice: { kind: "adhoc", scheduled: false } }));
    expect(host.querySelector(".banner-warning")).toBeNull();
  });

  it("đi từ trang của một buổi không diễn ra lúc này: báo kết quả không ghi vào buổi đó", async () => {
    await render(prep({ choice: { kind: "adhoc", scheduled: true } }), "m-cu");
    expect(host.textContent).toContain("Buổi thầy/cô vừa chọn không diễn ra lúc này");
  });
});
