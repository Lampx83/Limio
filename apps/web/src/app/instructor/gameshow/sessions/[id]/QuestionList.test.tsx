// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { QuestionResult } from "@/lib/gameshow/results";
import { QuestionList } from "./QuestionList";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const q = (number: number, correctCount: number): QuestionResult => ({
  number,
  prompt: `Đề ${number}`,
  options: [
    { letter: "A", label: "Phương án đúng", isCorrect: true, count: correctCount },
    { letter: "B", label: "Phương án sai", isCorrect: false, count: 10 - correctCount },
  ],
  answeredCount: 10,
  skippedCount: 0,
  correctCount,
  correctRate: correctCount / 10,
  avgResponseMs: 1000,
});

let host: HTMLDivElement;
let root: Root;
const render = (questions: QuestionResult[]) => act(async () => root.render(<QuestionList questions={questions} />));
beforeEach(async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await render([q(1, 9), q(2, 2), q(3, 5)]);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name)!;
const click = (name: string) => act(async () => button(name).click());
const press = (key: string) => act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key })); });
const order = () => [...host.querySelectorAll("ol > li")].map((li) => li.textContent!.match(/Câu (\d+)/)![1]);

describe("QuestionList", () => {
  it("đổi qua lại giữa hai cách sắp xếp, giữ nguyên số câu", async () => {
    expect(order()).toEqual(["1", "2", "3"]);
    await click("Sai nhiều nhất");
    expect(order()).toEqual(["2", "3", "1"]);
    expect(button("Sai nhiều nhất").getAttribute("aria-pressed")).toBe("true");
    await click("Theo thứ tự");
    expect(order()).toEqual(["1", "2", "3"]);
  });

  it("chỉ có một câu thì không hiện nút sắp xếp", async () => {
    await render([q(1, 9)]);
    expect(button("Sai nhiều nhất")).toBeUndefined();
  });

  it("chiếu một câu: giấu đáp án cho đến khi bấm, sang câu khác thì giấu lại", async () => {
    await click("Chiếu câu 2");
    expect(dialog()!.textContent).toContain("Đề 2");
    expect(dialog()!.textContent).not.toContain("người");
    expect(dialog()!.querySelector('[aria-label="Đáp án đúng"]')).toBeNull();
    await click("Hiện đáp án");
    expect(dialog()!.textContent).toContain("20% đúng trên 10 người trả lời");
    expect(dialog()!.querySelector('[aria-label="Đáp án đúng"]')).not.toBeNull();
    await click("Câu sau");
    expect(dialog()!.textContent).toContain("Đề 3");
    expect(dialog()!.textContent).not.toContain("người");
  });

  it("câu trước/câu sau theo thứ tự đang sắp xếp, dừng ở hai đầu; Esc để đóng", async () => {
    await click("Sai nhiều nhất");
    await click("Chiếu câu 2");
    expect(button("Câu trước").hasAttribute("disabled")).toBe(true);
    await press("ArrowLeft");
    expect(dialog()!.textContent).toContain("Đề 2");
    await press("PageDown");
    expect(dialog()!.textContent).toContain("Đề 3");
    await press("ArrowRight");
    expect(dialog()!.textContent).toContain("Đề 1");
    await press("ArrowRight");
    expect(dialog()!.textContent).toContain("Đề 1");
    await press("Escape");
    expect(dialog()).toBeNull();
  });

  it("mở là xin toàn màn hình; trình duyệt thoát toàn màn hình (Esc) thì đóng luôn", async () => {
    const setFullscreen = (el: Element | null) => {
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: el });
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    HTMLElement.prototype.requestFullscreen = async function (this: HTMLElement) { setFullscreen(this); };
    try {
      await click("Chiếu câu 1");
      expect(document.fullscreenElement).toBe(dialog());
      await act(async () => setFullscreen(null));
      expect(dialog()).toBeNull();
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).requestFullscreen;
      setFullscreen(null);
    }
  });
});
