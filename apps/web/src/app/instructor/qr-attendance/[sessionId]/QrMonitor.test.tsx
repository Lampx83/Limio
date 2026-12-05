// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QrMonitorView } from "@feedbackme/core-lms";
import QrMonitor from "./QrMonitor";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (userId: string, displayName: string, extra: Partial<QrMonitorView["groups"]["present"][number]> = {}) => ({
  userId,
  displayName,
  status: null,
  correctCount: null,
  total: null,
  flags: [],
  conflict: false,
  ...extra,
});
const AN = { userId: "u1", displayName: "An Nguyễn" };
const BINH = { userId: "u2", displayName: "Bình Trần" };
const CHI = { userId: "u3", displayName: "Chi Lê" };

function view(over: Partial<QrMonitorView> = {}, session: Partial<QrMonitorView["session"]> = {}): QrMonitorView {
  return {
    session: {
      id: "s1",
      meetingId: "m1",
      sectionId: "sec1",
      courseId: "c1",
      sectionLabel: "Lớp K65A",
      meetingStartsAt: "2026-12-07T01:00:00.000Z",
      phase: "ended",
      intakeRemainingMs: 0,
      settings: { perStudent: 1, durationSec: 30, intakeMin: 5, minCorrect: 0, requireRescan: false },
      ...session,
    },
    groups: { present: [], working: [], failed: [], notScanned: [row("u1", "An Nguyễn"), row("u2", "Bình Trần")] },
    unmarked: [AN, BINH],
    canMarkAbsent: true,
    ...over,
  };
}

let host: HTMLDivElement;
let root: Root;
let served: QrMonitorView;
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({ ok: true, status: 200, json: async () => (init?.method === "POST" ? {} : served) }));

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockClear();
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

async function render(initial: QrMonitorView) {
  served = initial;
  await act(async () => root.render(<QrMonitor initial={initial} />));
}
const button = (text: string, within: ParentNode = host) =>
  [...within.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
const click = async (el: HTMLElement) => act(async () => el.click());
const posts = () => fetchMock.mock.calls.filter((c) => c[1]?.method === "POST");

describe("QrMonitor — ghi vắng", () => {
  it("hỏi lại với danh sách tên, chỉ ghi sau khi xác nhận, đúng những người đã thấy", async () => {
    await render(view());
    await click(button("Ghi vắng cho 2 người chưa điểm danh")!);
    expect(dialog()!.textContent).toContain("An Nguyễn");
    expect(dialog()!.textContent).toContain("Bình Trần");
    expect(posts()).toHaveLength(0);

    // Trong lúc hộp đang mở, lớp có thêm người chưa điểm danh: không được ghi người giảng viên chưa thấy tên.
    served = view({ unmarked: [AN, BINH, CHI] });
    await act(async () => vi.advanceTimersByTimeAsync(4_100));
    await click(button("Ghi vắng", dialog()!)!);

    expect(posts()).toHaveLength(1);
    expect(posts()[0]![0]).toContain("/api/qr-attendance/meetings/m1/mark-absent");
    expect(JSON.parse(posts()[0]![1]!.body as string)).toEqual({ userIds: ["u1", "u2"] });
    expect(dialog()).toBeNull();
  });

  it("không có nút khi chưa được ghi vắng, hoặc không còn ai chưa điểm danh", async () => {
    await render(view({ canMarkAbsent: false }));
    expect(host.textContent).not.toContain("Ghi vắng cho");
    act(() => root.unmount());
    root = createRoot(host);
    await render(view({ unmarked: [] }));
    expect(host.textContent).not.toContain("Ghi vắng cho");
  });
});

describe("QrMonitor — phiên đang chạy", () => {
  const running = () =>
    view(
      {
        groups: {
          present: [row("u3", "Chi Lê", { status: "late", correctCount: 1, total: 1, flags: ["new_device"] })],
          working: [row("u1", "An Nguyễn", { total: 1 })],
          failed: [row("u2", "Bình Trần", { status: "absent", correctCount: 1, total: 1, conflict: true })],
          notScanned: [],
        },
        canMarkAbsent: false,
      },
      { phase: "open", intakeRemainingMs: 192_000 },
    );

  it("hiện bốn nhóm, nhãn nên kiểm tra, dòng lệch và giới hạn", async () => {
    await render(running());
    for (const heading of ["Đã có mặt (1)", "Đang làm (1)", "Chưa đạt / chưa nộp (1)", "Chưa quét (0)"])
      expect(host.textContent).toContain(heading);
    expect(host.textContent).toContain("Máy lạ");
    expect(host.textContent).toContain("đã quét QR, đang ghi là Vắng");
    expect(host.textContent).toContain("còn nhận 3:12");
    expect(host.textContent).toContain("Giới hạn");
    expect(host.querySelector('a[href="/instructor/qr-attendance/s1/chieu"]')!.getAttribute("target")).toBe("_blank");
    expect(host.querySelector('a[href="/instructor/courses/c1/sections/sec1/meetings/m1"]')).not.toBeNull();
    expect(host.textContent).not.toContain("Mở phiên mới");
  });

  it("giới hạn nói rõ link hoặc ảnh mã gửi cho người vắng vẫn dùng được và không bị gắn nhãn", async () => {
    await render(running());
    expect(host.textContent).toContain("gửi link, ảnh mã hoặc gọi video cho người vắng");
    expect(host.textContent).toContain("khoảng 25 giây");
    expect(host.textContent).toContain("không bị gắn nhãn nào");
  });

  it("'Kết thúc' hỏi lại kèm số người đang làm dở", async () => {
    await render(running());
    await click(button("Kết thúc")!);
    expect(dialog()!.textContent).toContain("Đang có 1 người làm dở");
    expect(posts()).toHaveLength(0);
    await click(button("Kết thúc phiên", dialog()!)!);
    expect(posts()[0]![0]).toContain("/api/qr-attendance/sessions/s1/end");
  });

  it("'+2 phút' gọi gia hạn; lỗi thì hiện chữ tiếng Việt", async () => {
    await render(running());
    fetchMock.mockImplementationOnce(async () => ({ ok: false, status: 409, json: async () => ({ error: "session_closed" }) }) as never);
    await click(button("+2 phút")!);
    expect(posts()[0]![0]).toContain("/api/qr-attendance/sessions/s1/extend");
    expect(host.textContent).toContain("Phiên điểm danh đã đóng. Báo giảng viên.");
  });

  it("phiên đã kết thúc thì có 'Mở phiên mới' cho đúng buổi", async () => {
    await render(view());
    expect(host.querySelector('a[href="/instructor/courses/c1/sections/sec1/qr?buoi=m1"]')!.textContent).toContain("Mở phiên mới");
    expect(button("+2 phút")).toBeUndefined();
    expect(button("Kết thúc")).toBeUndefined();
  });
});
