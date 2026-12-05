// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/SafeHtml", () => ({
  default: ({ html, className }: { html: string; className?: string }) => <span className={className} dangerouslySetInnerHTML={{ __html: html }} />,
}));
let camera: ((text: string) => boolean | Promise<boolean>) | null = null;
const stopCamera = vi.fn();
vi.mock("@/lib/qrCamera", () => ({
  startQrCamera: (_video: unknown, onText: (text: string) => boolean | Promise<boolean>) => {
    camera = onText;
    return stopCamera;
  },
}));

import { qrEntryUrl } from "@/lib/qrAttendance";
import QrStudent from "./QrStudent";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const question = {
  id: "q1",
  type: "mcq",
  prompt: "2 + 2 = ?",
  points: 1,
  config: { options: [{ id: "o1", label: "Bốn" }, { id: "o2", label: "Năm" }] },
  optionOrder: ["o2", "o1"],
};
const working = (over: Record<string, unknown> = {}) => ({
  state: "working",
  remainingMs: 45_000,
  requireRescan: false,
  rescanProofMs: 0,
  questions: [question],
  answers: {},
  ...over,
});

let me: unknown;
/** Trả lời cho yêu cầu ghi; hàm trả `undefined` nghĩa là thành công. */
let onWrite: (url: string, method: string) => { status: number; error: string } | "offline" | undefined;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const method = init?.method ?? "GET";
  if (method === "GET") return { ok: true, status: 200, json: async () => me };
  const fail = onWrite(url, method);
  if (fail === "offline") throw new TypeError("network");
  if (fail) return { ok: false, status: fail.status, json: async () => ({ error: fail.error }) };
  return { ok: true, status: 200, json: async () => ({ ok: true }) };
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockClear();
  stopCamera.mockClear();
  camera = null;
  onWrite = () => undefined;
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

const render = async (state: unknown, errorText?: string) => {
  me = state;
  await act(async () => root.render(<QrStudent sessionId="s1" errorText={errorText} />));
};
const page = () => document.body.textContent ?? "";
const button = (text: string) => [...document.body.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const click = (el: Element) => act(async () => (el as HTMLElement).click());
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
const writes = (part: string) => fetchMock.mock.calls.filter((c) => c[1]?.method && c[1].method !== "GET" && c[0].includes(part));
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

describe("QrStudent — trước và sau khi làm", () => {
  it("chưa đạt: chỉ nói số câu đúng, không hiện đáp án", async () => {
    await render({ state: "done", result: "failed", correctCount: 0, total: 1 });
    expect(page()).toContain("Chưa đạt: đúng 0/1 câu, báo giảng viên");
    expect(page().toLowerCase()).not.toContain("đáp án");
    expect(host.querySelector("input")).toBeNull();
  });

  it.each([
    [{ state: "done", result: "present", correctCount: 1, total: 1 }, "Đã ghi có mặt"],
    [{ state: "done", result: "late", correctCount: 1, total: 1 }, "Đã ghi có mặt (muộn)"],
    [{ state: "done", result: "not_submitted", correctCount: 0, total: 1 }, "Chưa nộp, báo giảng viên"],
    [{ state: "done", result: "conflict", correctCount: 1, total: 1 }, "Giảng viên đang ghi bạn khác trạng thái"],
    [{ state: "not_in_section", sectionName: "Lớp A" }, "Bạn không thuộc lớp Lớp A. Báo giảng viên."],
    [{ state: "already_present" }, "Bạn đã được ghi có mặt."],
    [{ state: "need_scan" }, "Đã quá hạn vào. Quét lại mã đang chiếu."],
    [{ state: "closed" }, "Phiên điểm danh đã đóng. Báo giảng viên."],
  ])("trạng thái %o", async (state, text) => {
    await render(state);
    expect(page()).toContain(text);
  });

  it("sẵn sàng: nói việc ghi nhận trình duyệt, bấm 'Bắt đầu' mới tạo lượt; giữ lỗi từ lần quét", async () => {
    await render({ state: "ready", sectionName: "Lớp A", questionCount: 2, durationSec: 60, requireRescan: false }, "Mã đã đổi. Quét lại mã đang chiếu.");
    expect(page()).toContain("2 câu · 60 giây");
    expect(page()).toContain("Limio ghi nhận trình duyệt dùng để điểm danh.");
    expect(page()).toContain("Mã đã đổi. Quét lại mã đang chiếu.");
    expect(writes("/start")).toHaveLength(0);
    me = working();
    await click(button("Bắt đầu")!);
    expect(writes("/start")).toHaveLength(1);
    expect(page()).toContain("2 + 2 = ?");
  });

  it("lượt đang làm trên máy khác thì nói rõ", async () => {
    fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 403, json: async () => ({ error: "attempt_other_device" }) }) as never);
    await render(null);
    expect(page()).toContain("Lượt này đang làm trên máy khác.");
  });
});

describe("QrStudent — đang làm", () => {
  it("chọn là lưu; nộp gửi kèm câu trả lời rồi hiện kết quả", async () => {
    await render(working());
    expect(page()).toContain("0:45");
    const options = host.querySelectorAll('input[type="radio"]');
    expect(options[0]!.closest("label")!.textContent).toContain("Năm"); // thứ tự đảo theo lượt
    await click(options[1]!);
    expect(bodyOf(writes("/answers")[0]!)).toEqual({ questionId: "q1", answer: { optionIds: ["o1"] } });
    me = { state: "done", result: "present", correctCount: 1, total: 1 };
    await click(button("Nộp")!);
    expect(bodyOf(writes("/submit")[0]!)).toEqual({ answers: { q1: { optionIds: ["o1"] } } });
    expect(page()).toContain("Đã ghi có mặt");
  });

  it("mất mạng khi lưu: giữ ở máy và thử lại", async () => {
    await render(working());
    onWrite = () => "offline";
    await click(host.querySelectorAll('input[type="radio"]')[0]!);
    expect(page()).toContain("Chưa lưu được, đang thử lại");
    onWrite = () => undefined;
    await wait(3_100);
    expect(writes("/answers")).toHaveLength(2);
    expect(bodyOf(writes("/answers")[1]!)).toEqual({ questionId: "q1", answer: { optionIds: ["o2"] } });
    expect(page()).not.toContain("Chưa lưu được");
    // Lần hỏi lại trạng thái không được xoá lựa chọn đang có trên máy.
    await wait(6_000);
    expect(host.querySelector<HTMLInputElement>('input[type="radio"]')!.checked).toBe(true);
  });

  it("mất mạng khi nộp: câu trả lời còn nguyên, bấm nộp lại được", async () => {
    await render(working());
    await click(host.querySelectorAll('input[type="radio"]')[1]!);
    onWrite = (url) => (url.includes("/submit") ? "offline" : undefined);
    await click(button("Nộp")!);
    expect(page()).toContain("Mất kết nối");
    expect(host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!.checked).toBe(true);
    expect(button("Nộp")!.disabled).toBe(false);
  });

  it("bắt quét lại và chưa có bằng chứng: chỉ có 'Quét mã để nộp'", async () => {
    await render(working({ requireRescan: true }));
    expect(button("Quét mã để nộp")).toBeDefined();
    expect(button("Nộp")).toBeUndefined();
  });

  it("đã quét bằng camera hệ thống: hiện hạn còn lại và nút 'Nộp'", async () => {
    await render(working({ requireRescan: true, rescanProofMs: 60_000 }));
    expect(page()).toContain("Đã quét. Bấm Nộp trong 60 giây.");
    expect(button("Nộp")).toBeDefined();
    expect(button("Quét mã để nộp")).toBeUndefined();
  });

  it("quét trong trang: bỏ qua mã khác, chờ mã đổi, rồi gửi quét lại và tự nộp", async () => {
    await render(working({ requireRescan: true }));
    await click(button("Quét mã để nộp")!);

    await act(async () => void (await camera!(qrEntryUrl("https://x.vn", "", "phien-khac", 5, "a"))));
    expect(page()).toContain("Đây không phải mã điểm danh của buổi này.");
    expect(writes("/rescan")).toHaveLength(0);

    onWrite = (url) => (url.includes("/rescan") ? { status: 409, error: "rescan_same_cycle" } : undefined);
    const old = qrEntryUrl("https://x.vn", "", "s1", 5, "a");
    await act(async () => void (await camera!(old)));
    await act(async () => void (await camera!(old)));
    expect(writes("/rescan")).toHaveLength(1);
    expect(page()).toContain("Chờ mã đổi rồi quét lại.");

    onWrite = () => undefined;
    me = { state: "done", result: "present", correctCount: 1, total: 1 };
    await act(async () => void (await camera!(qrEntryUrl("https://x.vn", "", "s1", 6, "b"))));
    expect(bodyOf(writes("/rescan")[1]!)).toEqual({ slot: 6, sig: "b" });
    expect(writes("/submit")).toHaveLength(1);
    expect(page()).toContain("Đã ghi có mặt");
    expect(stopCamera).toHaveBeenCalled();
  });
});
