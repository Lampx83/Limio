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
  quizzes: [
    { id: "z1", title: "Điểm danh 3", lessonTitle: "Bài 3", hidden: true, questionCount: 2, secPerQuestion: 90 },
    { id: "z2", title: "Ôn bài 4", lessonTitle: "Bài 4", hidden: false, questionCount: 25, secPerQuestion: null },
  ],
  ...over,
});

const quizReply = (url: string) => {
  const many = url.includes("quizId=z2");
  const prompts = many ? Array.from({ length: 25 }, (_, i) => `Ôn ${i + 1}`) : ["Thủ đô?", "Sông nào?"];
  return { questions: prompts.map((prompt, i) => ({ id: `${many ? "y" : "z"}${i + 1}`, type: "mcq", prompt })), skipped: many ? 0 : 3 };
};
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => ({
  ok: true,
  status: 200,
  json: async () =>
    init?.method === "POST"
      ? { sessionId: "s9", meetingId: "m9" }
      : url.includes("quiz-questions")
        ? quizReply(url)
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
    expect(host.querySelector('input[name="adhocDurationMin"]')).toBeNull(); // độ dài buổi tự tạo do máy chủ đặt

    await click(button("+ Gõ câu hỏi nhanh"));
    await type(host.querySelector('textarea[name="quickPrompt"]')!, "2 + 2 = ?");
    const options = host.querySelectorAll('input[name="optionLabel"]');
    await type(options[0]!, "4");
    await type(options[1]!, "5");
    await click(host.querySelector('input[aria-label="Đáp án đúng 1"]')!);
    expect(host.querySelector<HTMLInputElement>('input[name="durationMin"]')!.placeholder).toBe("0,5");
    await click(button("Mở điểm danh"));

    expect(fetchMock.mock.calls[0]![0]).toContain("/api/qr-attendance/sessions");
    expect(sentBody()).toEqual({
      sectionId: "sec1",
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

    await type(host.querySelector('select[name="source"]')!, "bank:b1");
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
    const warning = host.querySelector("[data-notice=warning]")!;
    expect(warning.textContent).toContain("Giờ này không trùng buổi nào trong lịch của lớp");
    expect(warning.textContent).toContain("không tính vào số buổi của lịch");
    expect(host.querySelector('a[href="/instructor/courses/c1/sections/sec1?tab=lich-day"]')).not.toBeNull();
    expect(host.querySelector('input[name="adhocDurationMin"]')).toBeNull();
    expect(button("Mở điểm danh")).toBeDefined();
  });

  it("lớp chưa đặt lịch thì không có cảnh báo nào", async () => {
    await render(prep({ choice: { kind: "adhoc", scheduled: false } }));
    expect(host.querySelector("[data-notice=warning]")).toBeNull();
  });

  it("đi từ trang của một buổi không diễn ra lúc này: báo kết quả không ghi vào buổi đó", async () => {
    await render(prep({ choice: { kind: "adhoc", scheduled: true } }), "m-cu");
    expect(host.textContent).toContain("Buổi thầy/cô vừa chọn không diễn ra lúc này");
  });
});

describe("giới hạn của các ô số", () => {
  const field = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  async function withOneQuestion() {
    await render(prep());
    await click(button("+ Gõ câu hỏi nhanh"));
    await type(host.querySelector('textarea[name="quickPrompt"]')!, "2 + 2 = ?");
    const options = host.querySelectorAll('input[name="optionLabel"]');
    await type(options[0]!, "4");
    await type(options[1]!, "5");
    await click(host.querySelector('input[aria-label="Đáp án đúng 1"]')!);
  }

  it("ghi khoảng cho phép dưới từng ô", async () => {
    await withOneQuestion();
    expect(host.textContent).toContain("Tối đa 1 (số câu đã chọn). Để trống: làm tất cả.");
    expect(host.textContent).toContain("Từ 0,25 đến 15 phút (0,5 phút là 30 giây). Để trống: 0,5 phút, tính 30 giây mỗi câu.");
    expect(host.textContent).toContain("Từ 1 đến 30 phút.");
    expect(host.textContent).toContain("0: nộp kịp giờ là có mặt. Tối đa bằng số câu mỗi người làm.");
  });

  it("thời gian làm bài tính bằng phút: gõ quá 15 thì báo đúng ô, sửa lại thì đổi ra giây khi gửi", async () => {
    await withOneQuestion();
    await type(field("durationMin"), "20");
    await click(button("Mở điểm danh"));
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("“Thời gian làm bài (phút)” phải là số từ 0,25 đến 15.");
    expect(field("durationMin").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(field("durationMin"));
    expect(fetchMock).not.toHaveBeenCalled();

    await type(field("durationMin"), "2");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(field("durationMin").getAttribute("aria-invalid")).toBeNull();
    await click(button("Mở điểm danh"));
    expect(sentBody().settings).toMatchObject({ durationSec: 120 });
  });

  it("phút lẻ đổi ra giây: 1,5 phút là 90 giây", async () => {
    await withOneQuestion();
    await type(field("durationMin"), "1.5");
    await click(button("Mở điểm danh"));
    expect(sentBody().settings).toMatchObject({ durationSec: 90 });
  });

  it.each([
    ["perStudent", "3", "“Mỗi sinh viên làm (số câu)” phải là số nguyên từ 1 đến 1."],
    ["durationMin", "15.1", "“Thời gian làm bài (phút)” phải là số từ 0,25 đến 15."],
    ["intakeMin", "0", "“Thời gian nhận người vào (phút)” phải là số nguyên từ 1 đến 30."],
    ["minCorrect", "2", "“Số câu đúng tối thiểu” phải là số nguyên từ 0 đến 1."],
    ["durationMin", "0.1", "“Thời gian làm bài (phút)” phải là số từ 0,25 đến 15."],
  ])("ô %s nhập %s thì báo đúng ô đó", async (name, value, message) => {
    await withOneQuestion();
    await type(field(name), value);
    await click(button("Mở điểm danh"));
    expect(host.querySelector('[role="alert"]')!.textContent).toBe(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("nguồn câu hỏi: quiz trong bài học", () => {
  const source = () => host.querySelector<HTMLSelectElement>('select[name="source"]')!;
  const pick = (value: string) => type(source(), value);
  const warning = () => [...host.querySelectorAll("[data-notice=warning]")].map((e) => e.textContent).find((t) => t?.includes("chưa ẩn"));

  it("một ô nguồn gồm quiz trong bài học và ngân hàng; chọn quiz ẩn thì không cảnh báo, có ghi số câu bỏ qua", async () => {
    await render(prep());
    expect([...source().querySelectorAll("optgroup")].map((g) => g.label)).toEqual(["Quiz trong bài học", "Ngân hàng câu hỏi"]);
    expect([...source().options].map((o) => o.textContent)).toContain("Bài 3 · Điểm danh 3 (2)");
    await pick("quiz:z1");
    expect(fetchMock.mock.calls[0]![0]).toContain("/api/qr-attendance/quiz-questions?sectionId=sec1&quizId=z1");
    expect(host.textContent).toContain("Bỏ qua 3 câu không dùng được");
    expect(warning()).toBeUndefined();
  });

  it("Chọn tất cả rồi gửi đúng câu quiz; bấm lại thì bỏ chọn", async () => {
    await render(prep());
    await pick("quiz:z1");
    await click(button("Chọn tất cả"));
    expect(host.textContent).toContain("Đã chọn 2 câu");
    await click(button("Bỏ chọn"));
    expect(host.textContent).toContain("Đã chọn 0 câu");
    await click(button("Chọn tất cả"));
    await click(button("Mở điểm danh"));
    expect(sentBody().quizQuestionIds).toEqual(["z1", "z2"]);
    expect(sentBody().bankQuestionIds).toEqual([]);
  });

  it("Chọn tất cả dừng ở 20 câu, kể cả câu đã chọn từ ngân hàng", async () => {
    await render(prep());
    await pick("bank:b1");
    await click(host.querySelector('input[aria-label="Chọn câu: Câu hai"]')!);
    await pick("quiz:z2");
    await click(button("Chọn tất cả"));
    expect(host.textContent).toContain("Đã chọn 20 câu");
    await click(button("Mở điểm danh"));
    expect(sentBody().bankQuestionIds).toEqual(["q2"]);
    expect(sentBody().quizQuestionIds).toHaveLength(19);
  });

  it("quiz chưa ẩn thì cảnh báo ngay, và vẫn cảnh báo khi đã chọn câu rồi chuyển nguồn", async () => {
    await render(prep());
    await pick("quiz:z2");
    expect(warning()).toContain("Ôn bài 4");
    await click(host.querySelector('input[aria-label="Chọn câu: Ôn 1"]')!);
    await pick("bank:b1");
    expect(warning()).toContain("Ôn bài 4");
  });

  it("tìm trong nội dung câu lọc câu quiz ngay trên máy", async () => {
    await render(prep());
    await pick("quiz:z1");
    await type(host.querySelector('input[name="search"]')!, "sông");
    expect(host.querySelector('input[aria-label="Chọn câu: Thủ đô?"]')).toBeNull();
    expect(host.querySelector('input[aria-label="Chọn câu: Sông nào?"]')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("thời gian làm bài mặc định theo quiz", () => {
  const source = () => host.querySelector<HTMLSelectElement>('select[name="source"]')!;
  const pick = (value: string) => type(source(), value);
  const durationField = () => host.querySelector<HTMLInputElement>('input[name="durationMin"]')!;

  it("chọn hết quiz có đặt giờ: ô để trống ghi số phút của quiz và gửi đúng số giây", async () => {
    await render(prep());
    await pick("quiz:z1");
    await click(button("Chọn tất cả"));
    expect(durationField().placeholder).toBe("3");
    expect(host.textContent).toContain("Để trống: 3 phút, theo quiz “Điểm danh 3” (1,5 phút mỗi câu).");
    await click(button("Mở điểm danh"));
    expect(sentBody().settings).toMatchObject({ durationSec: 180 });
  });

  it("chỉ chọn một câu của quiz thì chia theo số câu", async () => {
    await render(prep());
    await pick("quiz:z1");
    await click(host.querySelector('input[aria-label="Chọn câu: Thủ đô?"]')!);
    expect(durationField().placeholder).toBe("1,5");
  });

  it("quiz không đặt giờ: vẫn 30 giây mỗi câu và không gửi durationSec", async () => {
    await render(prep());
    await pick("quiz:z2");
    await click(host.querySelector('input[aria-label="Chọn câu: Ôn 1"]')!);
    expect(durationField().placeholder).toBe("0,5");
    expect(host.textContent).toContain("Để trống: 0,5 phút, tính 30 giây mỗi câu.");
    await click(button("Mở điểm danh"));
    expect(sentBody().settings.durationSec).toBeUndefined();
  });

  it("trộn câu quiz với câu gõ nhanh thì không theo quiz nữa", async () => {
    await render(prep());
    await pick("quiz:z1");
    await click(host.querySelector('input[aria-label="Chọn câu: Thủ đô?"]')!);
    await click(button("+ Gõ câu hỏi nhanh"));
    expect(durationField().placeholder).toBe("1");
    expect(host.textContent).not.toContain("theo quiz");
  });

  it("trộn câu của hai quiz thì không theo quiz nữa", async () => {
    await render(prep());
    await pick("quiz:z1");
    await click(host.querySelector('input[aria-label="Chọn câu: Thủ đô?"]')!);
    await pick("quiz:z2");
    await click(host.querySelector('input[aria-label="Chọn câu: Ôn 1"]')!);
    expect(durationField().placeholder).toBe("1");
    expect(host.textContent).not.toContain("theo quiz");
  });

  it("gõ số phút thì dùng số đó, không theo quiz", async () => {
    await render(prep());
    await pick("quiz:z1");
    await click(button("Chọn tất cả"));
    await type(durationField(), "4");
    await click(button("Mở điểm danh"));
    expect(sentBody().settings).toMatchObject({ durationSec: 240 });
  });
});

describe("bố cục gọn", () => {
  const source = () => host.querySelector<HTMLSelectElement>('select[name="source"]')!;
  const advanced = () => host.querySelector("details")!;
  const bar = () => host.querySelector("[data-open-bar]")!;
  const filledQuick = async () => {
    await click(button("+ Gõ câu hỏi nhanh"));
    await type(host.querySelector('textarea[name="quickPrompt"]')!, "2 + 2 = ?");
    const options = host.querySelectorAll('input[name="optionLabel"]');
    await type(options[0]!, "4");
    await type(options[1]!, "5");
    await click(host.querySelector('input[aria-label="Đáp án đúng 1"]')!);
  };

  it("nút gõ câu hỏi nhanh luôn nằm trước danh sách câu, kể cả khi đã chọn nguồn", async () => {
    await render(prep());
    expect(button("+ Gõ câu hỏi nhanh")).toBeDefined();
    await type(source(), "quiz:z1");
    const list = host.querySelector("ul")!;
    expect(button("+ Gõ câu hỏi nhanh").compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("không có quiz hay ngân hàng nào: vẫn có nút gõ nhanh", async () => {
    await render(prep({ quizzes: [], banks: [] }));
    expect(button("+ Gõ câu hỏi nhanh")).toBeDefined();
  });

  it("ô nguồn chiếm cả hàng và có tên đầy đủ khi rê chuột", async () => {
    await render(prep());
    await type(source(), "quiz:z1");
    expect(source().title).toBe("Bài 3 · Điểm danh 3 (2)");
    expect(source().closest(".sm\\:grid-cols-2")).toBeNull();
  });

  it("Cài đặt gấp sẵn, dòng tóm tắt cho biết giá trị đang dùng", async () => {
    await render(prep());
    await filledQuick();
    expect(advanced().open).toBe(false);
    expect(advanced().querySelector("summary")!.textContent).toContain("Cài đặt");
    expect(advanced().querySelector("summary")!.textContent).toContain("1 câu mỗi người · làm bài 0,5 phút · nhận người vào 5 phút");
    await type(host.querySelector('input[name="durationMin"]')!, "2");
    expect(advanced().querySelector("summary")!.textContent).toContain("làm bài 2 phút");
  });

  it("mở Cài đặt bằng tay thì sửa được như cũ", async () => {
    await render(prep());
    await filledQuick();
    await click(advanced().querySelector("summary")!);
    expect(advanced().open).toBe(true);
  });

  it("ô trong Cài đặt gõ sai: tự mở Cài đặt, báo lỗi và đưa con trỏ về ô đó, lần nào cũng vậy", async () => {
    await render(prep());
    await filledQuick();
    await type(host.querySelector('input[name="durationMin"]')!, "20");
    await click(button("Mở điểm danh"));
    expect(advanced().open).toBe(true);
    const field = host.querySelector<HTMLInputElement>('input[name="durationMin"]')!;
    expect(document.activeElement).toBe(field);
    (document.activeElement as HTMLElement).blur();
    await click(button("Mở điểm danh"));
    expect(document.activeElement).toBe(field);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("thanh Mở điểm danh nói còn thiếu gì: chưa có câu, rồi sẵn sàng", async () => {
    await render(prep());
    expect(bar().textContent).toContain("Chọn hoặc gõ ít nhất 1 câu hỏi.");
    expect(button("Mở điểm danh").disabled).toBe(true);
    await filledQuick();
    expect(bar().textContent).toContain("Sẵn sàng: 1 câu, làm bài 0,5 phút.");
    expect(button("Mở điểm danh").disabled).toBe(false);
  });

  it("lớp có nhiều buổi trong giờ: nhắc chọn buổi trước", async () => {
    const meetings = [
      { id: "m1", seq: 1, startsAt: "2026-12-07T01:00:00.000Z", endsAt: "2026-12-07T03:00:00.000Z", adhoc: false },
      { id: "m2", seq: 2, startsAt: "2026-12-07T01:30:00.000Z", endsAt: "2026-12-07T04:00:00.000Z", adhoc: false },
    ];
    await render(prep({ choice: { kind: "meetings", meetings } }));
    await filledQuick();
    expect(bar().textContent).toContain("Chọn buổi học ở trên.");
    expect(button("Mở điểm danh").disabled).toBe(true);
  });

  it("quá 20 câu thì thanh báo tối đa 20", async () => {
    await render(prep());
    await type(source(), "quiz:z2");
    await click(button("Chọn tất cả"));
    expect(button("+ Gõ câu hỏi nhanh")).toBeUndefined(); // đủ 20 thì hết chỗ gõ thêm
    expect(bar().textContent).toContain("Sẵn sàng: 20 câu");
  });

  it("cảnh báo quiz chưa ẩn có khung nền riêng, không chỉ chữ đỏ", async () => {
    await render(prep());
    await type(source(), "quiz:z2");
    const note = host.querySelector("[data-notice=warning]")!;
    expect(note.className).toContain("bg-warning-50");
    expect(note.getAttribute("role")).toBe("note");
  });
});
