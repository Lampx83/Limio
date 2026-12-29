// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExamMetaForm from "./ExamMetaForm";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/RichTextEditor", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const initial = {
  title: "Đề 1",
  description: "",
  durationMin: 60,
  openAt: "2026-12-29T08:00",
  closeAt: "2026-12-30T08:00",
  attemptPolicy: "single" as const,
  gradingMode: "auto" as const,
  proctoringLevel: "none" as const,
  shuffleQuestions: true,
  shuffleOptions: true,
  showResultsAfterSubmit: true,
  kind: "written" as const,
};

let host: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn();

async function render(mode: "create" | "edit") {
  await act(async () => {
    root.render(
      <ExamMetaForm mode={mode} courseId="c1" examId="e1" initial={initial as never} />,
    );
  });
  // Mở mục nâng cao nếu các ô tuỳ chọn đang ẩn.
  if (!host.textContent?.includes("Trộn thứ tự câu hỏi")) {
    const toggle = [...host.querySelectorAll("button")].find((b) => b.type === "button");
    await act(async () => toggle?.click());
  }
}

const box = (text: string) =>
  [...host.querySelectorAll("label")]
    .find((l) => l.textContent?.includes(text))!
    .querySelector("input") as HTMLInputElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
  vi.stubGlobal("fetch", fetchMock);
  router.refresh.mockReset();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("ExamMetaForm — ô trộn đề", () => {
  it("sửa đề: bỏ tích là lưu ngay, không cần bấm nút cuối trang", async () => {
    await render("edit");
    await act(async () => box("Trộn thứ tự câu hỏi").click());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toContain("/api/exams/e1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ shuffleQuestions: false });
    expect(box("Trộn thứ tự câu hỏi").checked).toBe(false);
    expect(host.textContent).toContain("Đã lưu");
    expect(router.refresh).toHaveBeenCalled();
  });

  it("lưu hỏng thì ô trở lại như cũ và báo lỗi", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "exam_has_attempts" }) });
    await render("edit");
    await act(async () => box("Trộn thứ tự đáp án").click());
    expect(box("Trộn thứ tự đáp án").checked).toBe(true);
    expect(host.textContent).toContain("Chưa lưu được");
  });

  it("tạo đề: chưa có đề để lưu nên chỉ đổi trên form", async () => {
    await render("create");
    await act(async () => box("Trộn thứ tự câu hỏi").click());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(box("Trộn thứ tự câu hỏi").checked).toBe(false);
  });
});
