// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceOverviewRow, CourseAttendanceOverview } from "@feedbackme/core-lms";
import AttendanceOverviewTable from "./AttendanceOverviewTable";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh }) }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (userId: string, displayName: string, over: Partial<AttendanceOverviewRow> = {}): AttendanceOverviewRow => ({
  userId,
  displayName,
  email: `${userId}@e.com`,
  sectionId: "s1",
  sectionLabel: "Lớp A",
  cells: [],
  scores: [],
  present: 0,
  late: 0,
  absent: 0,
  excused: 0,
  attendedRate: null,
  consecutiveAbsent: 0,
  needsAttention: false,
  ...over,
});

const view = (over: Partial<CourseAttendanceOverview> = {}): CourseAttendanceOverview => ({
  courseId: "c1",
  courseTitle: "UI/UX",
  sections: [{ id: "s1", label: "Lớp A" }],
  selected: "s1",
  meetings: [
    { id: "m1", sectionId: "s1", startsAt: "2026-12-03T01:00:00.000Z", lock: null },
    { id: "m2", sectionId: "s1", startsAt: "2026-12-05T01:00:00.000Z", lock: null },
    { id: "m3", sectionId: "s1", startsAt: "2026-12-10T01:00:00.000Z", lock: null },
  ],
  meetingCount: 3,
  rows: [
    row("an", "An Nguyễn", { cells: ["present", "late", null], present: 1, late: 1, attendedRate: 1 }),
    row("binh", "Bình Trần", { cells: ["excused", "absent", "absent"], excused: 1, absent: 2, attendedRate: 0, consecutiveAbsent: 2, needsAttention: true }),
    row("chi", "Chi Lê", { cells: [null, null, null] }),
  ],
  ...over,
});

function render(v: CourseAttendanceOverview) {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<AttendanceOverviewTable view={v} />);
  return host;
}

const headers = (el: Element) => [...el.querySelectorAll("thead th")].map((th) => th.textContent?.replace(/[▲▼]/g, "").trim());
const bodyRows = (el: Element) => [...el.querySelectorAll("tbody tr")];
const marks = (tr: Element) => [...tr.querySelectorAll("[data-cell]")].map((c) => [c.textContent, c.getAttribute("aria-label")]);

describe("AttendanceOverviewTable", () => {
  it("nút Xuất Excel tải đúng lớp đang xem; lớp chưa có học viên thì không có nút", () => {
    const link = (v: CourseAttendanceOverview) => [...render(v).querySelectorAll("a[download]")].map((a) => [a.textContent?.trim(), a.getAttribute("href")]);
    expect(link(view())).toEqual([["Xuất Excel", "/api/courses/c1/attendance-export?lop=s1"]]);
    expect(link(view({ selected: "all", meetings: [] }))).toEqual([["Xuất Excel", "/api/courses/c1/attendance-export?lop=all"]]);
    expect(link(view({ rows: [] }))).toEqual([]);
  });

  it("một lớp: mỗi buổi một cột, tiêu đề dẫn tới trang điểm danh của buổi", () => {
    const el = render(view());
    expect(headers(el)).toEqual(["STT", "Sinh viên", "03/12", "05/12", "10/12", "Có mặt", "Muộn", "Vắng", "Có phép", "Chuyên cần"]);
    expect([...el.querySelectorAll("thead a")].map((a) => a.getAttribute("href"))).toEqual(
      ["m1", "m2", "m3"].map((m) => `/instructor/courses/c1/sections/s1/meetings/${m}`),
    );
    expect(el.querySelector("select")).toBeNull();
  });

  it("buổi không gắn quiz: ô ghi bằng chữ Có mặt, Muộn, Vắng, Có phép; chưa điểm danh khác vắng", () => {
    const [an, binh, chi] = bodyRows(render(view()));
    expect(marks(an!)).toEqual([["Có mặt", "Có mặt"], ["Muộn", "Muộn"], ["–", "Chưa điểm danh"]]);
    expect(marks(binh!)).toEqual([["Có phép", "Có phép"], ["Vắng", "Vắng"], ["Vắng", "Vắng"]]);
    expect(binh!.textContent).toContain("Vắng 2 buổi liên tiếp");
    expect(an!.textContent).toContain("100%");
    expect(binh!.textContent).toContain("0%");
    expect(chi!.textContent).toContain("—");
    expect(chi!.textContent).not.toContain("%");
  });

  it("thẻ số liệu và chú giải", () => {
    const el = render(view());
    const stats = [...el.querySelectorAll("[data-stat]")].map((s) => s.textContent);
    expect(stats).toEqual(["3Sinh viên", "3Buổi", "50%Chuyên cần", "1Cần chú ý"]);
    // Ô đã ghi bằng chữ nên chú giải chỉ còn giải nghĩa dấu gạch.
    expect([...el.querySelectorAll('ul[aria-label="Chú giải"] li')].map((li) => li.textContent)).toEqual(["–Chưa điểm danh"]);
    expect(el.textContent).toContain("Chuyên cần = (có mặt + muộn) / (có mặt + muộn + vắng).");
  });

  it("tất cả lớp: có cột Lớp và ô chọn lớp, không có cột buổi", () => {
    const el = render(
      view({
        sections: [{ id: "s1", label: "Lớp A" }, { id: "s2", label: "Lớp B" }],
        selected: "all",
        meetings: [],
        rows: [row("an", "An Nguyễn"), row("dung", "Dũng Phạm", { sectionId: "s2", sectionLabel: "Lớp B" })],
      }),
    );
    expect(headers(el)).toEqual(["STT", "Sinh viên", "Lớp", "Có mặt", "Muộn", "Vắng", "Có phép", "Chuyên cần"]);
    expect([...el.querySelectorAll("select option")].map((o) => o.textContent)).toEqual(["Lớp A", "Lớp B", "Tất cả lớp"]);
    expect(bodyRows(el)[1]!.textContent).toContain("Lớp B");
    expect(el.querySelectorAll("[data-cell]")).toHaveLength(0);
  });

  it("lớp chưa có buổi, chưa có học viên, hoặc không có lớp nào", () => {
    expect(render(view({ meetings: [], meetingCount: 0 })).textContent).toContain("Chưa có buổi nào đã diễn ra.");
    expect(render(view({ rows: [] })).textContent).toContain("Lớp chưa có học viên nào.");
    const none = render(view({ sections: [], selected: null, meetings: [], meetingCount: 0, rows: [] }));
    expect(none.textContent).toContain("Chưa có lớp nào để xem.");
    expect(none.querySelector("table")).toBeNull();
  });
});

describe("sửa tay trong bảng", () => {
  let host: HTMLDivElement;
  let root: Root;
  let reply: { ok: boolean; body: unknown } | "offline";
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (reply === "offline") throw new TypeError("Failed to fetch");
    const { ok, body } = reply;
    return { ok, status: ok ? 200 : 409, json: async () => body };
  });

  beforeEach(() => {
    reply = { ok: true, body: { changed: 1 } };
    fetchMock.mockClear();
    refresh.mockClear();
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

  const show = (v: CourseAttendanceOverview) => act(() => root.render(<AttendanceOverviewTable view={v} />));
  const cellButtons = (name: string) => [...host.querySelectorAll<HTMLButtonElement>("tbody button")].filter((b) => b.getAttribute("aria-label")!.includes(name));
  const dialog = () => host.querySelector('[role="dialog"]');
  const option = (text: string) => [...dialog()!.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const click = async (el: Element) => {
    await act(async () => {
      (el as HTMLElement).click();
    });
  };
  const cellsOf = (index: number) => marks(bodyRows(host)[index]!).map(([mark]) => mark);

  it("mỗi ô của buổi còn sửa được là một nút đọc được tên, ngày và trạng thái", () => {
    show(view());
    expect(cellButtons("An Nguyễn").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Sửa điểm danh An Nguyễn, buổi 03/12: Có mặt",
      "Sửa điểm danh An Nguyễn, buổi 05/12: Muộn",
      "Sửa điểm danh An Nguyễn, buổi 10/12: Chưa điểm danh",
    ]);
    expect(host.textContent).toContain("Bấm vào một ô để sửa điểm danh.");
  });

  it("buổi bị khoá không có nút, rê chuột thấy lý do", () => {
    const v = view();
    v.meetings = [
      { ...v.meetings[0]!, lock: "closed" },
      { ...v.meetings[1]!, lock: "not_assigned" },
      { ...v.meetings[2]!, lock: "not_open" },
    ];
    show(v);
    expect(host.querySelectorAll("tbody button")).toHaveLength(0);
    expect([...bodyRows(host)[0]!.querySelectorAll("[data-cell]")].map((c) => c.getAttribute("title"))).toEqual([
      "Có mặt · Đã quá hạn sửa (7 ngày sau buổi học)",
      "Muộn · Buổi này không xếp thầy/cô dạy",
      "Chưa điểm danh · Chưa đến giờ điểm danh",
    ]);
    expect(host.textContent).not.toContain("Bấm vào một ô để sửa điểm danh.");
    expect(host.textContent).toContain("Buổi quá 7 ngày chỉ xem được.");
    expect(host.textContent).toContain("Buổi không xếp thầy/cô dạy chỉ xem được.");
  });

  it("buổi không xếp mình dạy thì ngày ở đầu cột không phải liên kết, vì trang buổi sẽ đẩy ra", () => {
    const v = view();
    v.meetings = [{ ...v.meetings[0]!, lock: "closed" }, { ...v.meetings[1]!, lock: "not_assigned" }, v.meetings[2]!];
    show(v);
    expect([...host.querySelectorAll("thead a")].map((a) => a.textContent)).toEqual(["03/12", "10/12"]);
    const plain = [...host.querySelectorAll("thead th")][3]!;
    expect(plain.textContent).toBe("05/12");
    expect(plain.querySelector("[title]")!.getAttribute("title")).toBe("Buổi này không xếp thầy/cô dạy");
  });

  it("nhấp đúp vào ô không lưu nhầm và không làm hộp chớp tắt", async () => {
    show(view());
    await click(cellButtons("An Nguyễn")[2]!);
    // Cú nhấp thứ hai của nhấp đúp rơi vào hộp vừa mở: trúng nút trạng thái hoặc nền mờ.
    for (const target of [option("Vắng"), dialog()!]) {
      await act(async () => {
        target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
    await act(async () => {
      option("Vắng").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("mạng treo: quá 15 giây thì thôi chờ, báo chưa chắc đã lưu và đóng được hộp", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementationOnce(
        (_url, init) =>
          new Promise((_, reject) => {
            init!.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      );
      show(view());
      await click(cellButtons("An Nguyễn")[2]!);
      await click(option("Vắng"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(dialog()!.textContent).toContain("Mạng quá chậm nên chưa chắc đã lưu.");
      await click(option("Đóng"));
      expect(dialog()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("bấm ô, chọn trạng thái: lưu đúng buổi đúng người, ô đổi ngay và tải lại số liệu", async () => {
    show(view());
    await click(cellButtons("An Nguyễn")[2]!);
    expect(dialog()!.textContent).toContain("An Nguyễn");
    expect([...dialog()!.querySelectorAll("[aria-pressed]")].map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Có mặt", "false"],
      ["Muộn", "false"],
      ["Vắng", "false"],
      ["Có phép", "false"],
    ]);

    await click(option("Vắng"));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect([url, init!.method]).toEqual(["/api/meetings/m3/attendance", "PUT"]);
    expect(JSON.parse(init!.body as string)).toEqual({ entries: [{ userId: "an", status: "absent" }] });
    expect(dialog()).toBeNull();
    expect(cellsOf(0)).toEqual(["Có mặt", "Muộn", "Vắng"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("chọn đúng trạng thái đang có thì chỉ đóng, không gửi gì", async () => {
    show(view());
    await click(cellButtons("An Nguyễn")[0]!);
    expect(option("Có mặt").getAttribute("aria-pressed")).toBe("true");
    await click(option("Có mặt"));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it("máy chủ từ chối hoặc mất mạng: hộp vẫn mở kèm lý do, ô giữ nguyên", async () => {
    show(view());
    await click(cellButtons("Chi Lê")[0]!);
    reply = { ok: false, body: { error: "attendance_closed" } };
    await click(option("Có mặt"));
    expect(dialog()!.textContent).toContain("Đã quá hạn sửa điểm danh (7 ngày sau buổi học).");
    reply = "offline";
    await click(option("Có mặt"));
    expect(dialog()!.textContent).toContain("Chưa lưu được vì mạng không ổn định.");
    expect(cellsOf(2)).toEqual(["–", "–", "–"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("đóng hộp bằng nút Đóng hoặc phím Esc, con trỏ về đúng ô", async () => {
    show(view());
    const cell = cellButtons("Bình Trần")[1]!;
    await click(cell);
    await click(option("Đóng"));
    expect(dialog()).toBeNull();
    await click(cell);
    await act(async () => {
      dialog()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(cell);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("số liệu mới từ máy chủ thay cho ô vừa sửa tạm", async () => {
    show(view());
    await click(cellButtons("An Nguyễn")[2]!);
    await click(option("Vắng"));
    // Người khác sửa tiếp thành "Có phép" trước lần tải lại.
    const fresh = view();
    fresh.rows[0] = { ...fresh.rows[0]!, cells: ["present", "late", "excused"] };
    show(fresh);
    expect(cellsOf(0)).toEqual(["Có mặt", "Muộn", "Có phép"]);
  });
});

describe("điểm quiz trong ô", () => {
  const scored = () => {
    const v = view();
    v.rows[0] = { ...v.rows[0]!, scores: [{ correct: 2, total: 3 }, null, { correct: 0, total: 3 }] };
    return v;
  };

  it("ô có bài quiz hiện số câu đúng thay ký hiệu, vẫn đọc được trạng thái; ô khác giữ ký hiệu", () => {
    const el = render(scored());
    expect(marks(bodyRows(el)[0]!)).toEqual([
      ["2/3", "Có mặt, quiz 2/3 câu đúng"],
      ["Muộn", "Muộn"],
      ["0/3", "Chưa điểm danh, quiz 0/3 câu đúng"],
    ]);
    expect(bodyRows(el)[0]!.querySelector("button")!.getAttribute("aria-label")).toBe("Sửa điểm danh An Nguyễn, buổi 03/12: Có mặt, quiz 2/3 câu đúng");
    expect(el.textContent).toContain("Ô có số là điểm quiz (số câu đúng / số câu); màu nền là trạng thái điểm danh.");
    expect(render(view()).textContent).not.toContain("Ô có số là điểm quiz");
  });

  it("hộp sửa cho thấy điểm quiz; sửa trạng thái xong điểm vẫn còn", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ changed: 1 }) })));
    try {
      act(() => root.render(<AttendanceOverviewTable view={scored()} />));
      await act(async () => host.querySelector<HTMLButtonElement>("tbody button")!.click());
      const dialog = host.querySelector('[role="dialog"]')!;
      expect(dialog.textContent).toContain("Quiz 2/3 câu đúng");
      await act(async () => [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Vắng")!.click());
      expect(marks(bodyRows(host)[0]!)[0]).toEqual(["2/3", "Vắng, quiz 2/3 câu đúng"]);
    } finally {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  });
});
