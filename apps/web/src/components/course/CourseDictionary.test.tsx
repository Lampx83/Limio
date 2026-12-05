// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourseDictionary from "./CourseDictionary";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const toggle = vi.fn();
vi.mock("@/components/useExclusiveAudio", () => ({ useExclusiveAudio: () => ({ playingId: null, toggle }) }));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  toggle.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const entries = [
  { text: "spill the tea", lessonId: "L1", lessonTitle: "Lesson 1 · Rumours", anchor: "muc-1-spill-the-tea", meaning: "share gossip", audioUrl: "/a.mp4" },
  { text: "the big cheese", lessonId: "L2", lessonTitle: "Lesson 2 · Bosses", anchor: "", meaning: "an important person", example: "Meet the big cheese." },
  { text: "文件", lessonId: "L3", lessonTitle: "Bài 3", anchor: "", reading: "wénjiàn", meaning: "tài liệu", example: "这份文件很重要。", exampleReading: "Zhè fèn wénjiàn hěn zhòngyào.", exampleMeaning: "Tài liệu này rất quan trọng.", note: "Lượng từ là 份.", exampleAudioUrl: "/e.mp3" },
  { text: "Quick review", lessonId: "L2", lessonTitle: "Lesson 2 · Bosses", anchor: "muc-on" },
];
const mount = () => act(async () => root.render(<CourseDictionary slug="english-idioms" entries={entries} />));
const type = (value: string) =>
  act(async () => {
    const input = host.querySelector("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const links = () => [...host.querySelectorAll("li a")].map((a) => [a.textContent, a.getAttribute("href")]);
const letters = () => [...host.querySelectorAll("nav button")].map((b) => b.textContent);
const open = (letter: string) => act(async () => [...host.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => b.textContent === letter)!.click());

describe("CourseDictionary", () => {
  it("chưa gõ thì là bảng A–Z, mỗi lần một chữ cái; mục không có nghĩa không vào bảng", async () => {
    await mount();
    expect(letters()).toEqual(["B", "S", "W"]);
    expect(links()).toEqual([["the big cheese", "/learn/english-idioms/lessons/L2"]]);
    expect(host.textContent).toContain("an important person");
    await open("S");
    expect(links()).toEqual([["spill the tea", "/learn/english-idioms/lessons/L1#muc-1-spill-the-tea"]]);
  });

  it("từ tiếng Trung kèm phiên âm, câu ví dụ có phiên âm và dịch, ghi chú, tiếng câu ví dụ", async () => {
    await mount();
    await open("W");
    for (const part of ["wénjiàn", "这份文件很重要。", "Zhè fèn wénjiàn hěn zhòngyào.", "Tài liệu này rất quan trọng."]) expect(host.textContent).toContain(part);
    expect(host.querySelector("details")!.textContent).toContain("Lượng từ là 份.");
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label^="Nghe câu ví dụ"]')!.click());
    expect(toggle).toHaveBeenCalledWith("L3##文件:vd", "/e.mp3");
  });

  it("gõ nghĩa hay pinyin thì ra từ và nói khớp ở đâu; một chữ Hán cũng tìm; không có thì nói ra", async () => {
    await mount();
    await type("gossip");
    expect(links()).toEqual([["spill the tea", "/learn/english-idioms/lessons/L1#muc-1-spill-the-tea"]]);
    expect(host.textContent).toContain("khớp trong nghĩa");
    await type("wenjian");
    expect(links()).toEqual([["文件", "/learn/english-idioms/lessons/L3"]]);
    expect(host.textContent).toContain("khớp phiên âm");
    await type("件");
    expect(links()).toEqual([["文件", "/learn/english-idioms/lessons/L3"]]);
    await type("quick review");
    expect(links()).toEqual([["Quick review", "/learn/english-idioms/lessons/L2#muc-on"]]);
    await type("zzz");
    expect(links()).toEqual([]);
    expect(host.textContent).toContain("Không thấy mục nào khớp");
  });

  it("mục có tiếng thì nghe được ngay trong bảng", async () => {
    await mount();
    await open("S");
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Nghe: spill the tea"]')!.click());
    expect(toggle).toHaveBeenCalledWith("L1#muc-1-spill-the-tea#spill the tea", "/a.mp4");
  });
});
