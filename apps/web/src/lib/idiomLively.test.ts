// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildLively, handleLivelyClick, splitWords, wordIndexAt, wordStartTimes } from "./idiomLively";

const section = (n: number, name: string) =>
  `<h3>${n}. ${name}</h3><figure><img src="/a${n}.webp" alt="${name}"></figure><p><strong>${name}</strong> — meaning.</p>` +
  `<p><strong>Examples</strong></p><ul><li>Could you lend a hand with these boxes?</li><li>She didn't win, but practice makes perfect.</li></ul>`;
const HTML = `<h2>Six idioms</h2>${section(1, "lend a hand")}${section(2, "couch potato")}`;
const LABELS = { listen: "Listen and read along" };

class FakeUtterance {
  lang = "";
  rate = 1;
  onstart: (() => void) | null = null;
  onboundary: ((e: { charIndex: number; name?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}
const spoken: FakeUtterance[] = [];
const synth = { speak: vi.fn((u: FakeUtterance) => void spoken.push(u)), cancel: vi.fn() };

function mount(html: string): HTMLElement {
  const box = document.createElement("div");
  box.innerHTML = html;
  box.addEventListener("click", (e) => handleLivelyClick(e as never));
  document.body.append(box);
  return box;
}
const lit = (box: Element) => Array.from(box.querySelectorAll(".lk-w[data-on]"), (w) => w.textContent);
const buttons = (box: Element) => Array.from(box.querySelectorAll<HTMLButtonElement>("button.lk-say"));

beforeEach(() => {
  spoken.length = 0;
  synth.speak.mockClear();
  synth.cancel.mockClear();
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
});
afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("tách và dò từ", () => {
  it("mỗi từ là một khoảng ký tự, dấu câu đi liền từ", () => {
    expect(splitWords("She didn't win, ok?")).toEqual([
      { start: 0, end: 3 },
      { start: 4, end: 10 },
      { start: 11, end: 15 },
      { start: 16, end: 19 },
    ]);
  });

  it("vị trí ký tự máy đọc báo về rơi vào đúng từ, kể cả khi trúng khoảng trắng", () => {
    const words = splitWords("lend a hand");
    expect([0, 3, 4, 5, 7, 10, 99].map((i) => wordIndexAt(words, i))).toEqual([0, 0, 0, 1, 2, 2, 2]);
  });

  it("khi máy không báo vị trí: mốc thời gian tăng dần, từ dài giữ lâu hơn, đọc chậm thì mốc giãn ra", () => {
    const words = splitWords("a extraordinarily b");
    const [a, b, c] = wordStartTimes(words, 1);
    expect(a).toBe(0);
    expect(c! - b!).toBeGreaterThan(b! - a!);
    expect(wordStartTimes(words, 0.5)[2]).toBeCloseTo(c! * 2);
  });
});

describe("dựng trong bài", () => {
  it("mỗi câu ví dụ có một nút nghe, giữ nguyên chữ của câu", () => {
    const box = mount(buildLively(HTML, LABELS));
    const items = Array.from(box.querySelectorAll("li"));
    expect(buttons(box)).toHaveLength(4);
    expect(buttons(box)[0]!.getAttribute("aria-label")).toBe("Listen and read along");
    expect(items[0]!.querySelector(".lk-line")!.textContent).toBe("Could you lend a hand with these boxes?");
    expect(items[0]!.querySelectorAll(".lk-w")).toHaveLength(8);
  });

  it("hình của mục thành ngữ chuyển động; hình ở bài khác thì không", () => {
    const box = mount(buildLively(`<figure><img src="/x.webp" alt="x"></figure><p>thường</p>${HTML}`, LABELS));
    expect(Array.from(box.querySelectorAll("figure"), (f) => f.hasAttribute("data-lively"))).toEqual([false, true, true]);
  });

  it("bài không có mục Examples thì giữ nguyên từng ký tự", () => {
    const plain = `<h3>Ghi chú</h3><figure><img src="/x.webp"></figure><ul><li>một</li></ul>`;
    expect(buildLively(plain, LABELS)).toBe(plain);
  });

  it("trình duyệt không đọc được thì vẫn có hình chuyển động, không dựng nút", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    const box = mount(buildLively(HTML, LABELS));
    expect(buttons(box)).toHaveLength(0);
    expect(box.querySelectorAll("figure[data-lively]")).toHaveLength(2);
  });
});

describe("đọc theo", () => {
  it("bấm nút thì đọc đúng câu bằng tiếng Anh, tô từ đang đọc, đọc xong thì tắt", () => {
    const box = mount(buildLively(HTML, LABELS));
    buttons(box)[0]!.click();
    const u = spoken[0]!;
    expect([u.text, u.lang]).toEqual(["Could you lend a hand with these boxes?", "en-US"]);
    expect(buttons(box)[0]!.getAttribute("aria-pressed")).toBe("true");
    u.onboundary!({ charIndex: 10, name: "word" });
    expect(lit(box)).toEqual(["lend"]);
    u.onboundary!({ charIndex: 17, name: "word" });
    expect(lit(box)).toEqual(["hand"]);
    u.onend!();
    expect(lit(box)).toEqual([]);
    expect(buttons(box)[0]!.getAttribute("aria-pressed")).toBe("false");
  });

  it("bấm câu khác thì câu đang đọc dừng và bỏ tô", () => {
    const box = mount(buildLively(HTML, LABELS));
    buttons(box)[0]!.click();
    spoken[0]!.onboundary!({ charIndex: 0, name: "word" });
    buttons(box)[1]!.click();
    expect(synth.cancel).toHaveBeenCalled();
    expect(lit(box)).toEqual([]);
    spoken[0]!.onboundary!({ charIndex: 10, name: "word" });
    spoken[0]!.onend!();
    expect(lit(box)).toEqual([]);
    expect(buttons(box)[1]!.getAttribute("aria-pressed")).toBe("true");
  });

  it("bấm lại nút đang đọc thì dừng", () => {
    const box = mount(buildLively(HTML, LABELS));
    buttons(box)[0]!.click();
    buttons(box)[0]!.click();
    expect(spoken).toHaveLength(1);
    expect(buttons(box)[0]!.getAttribute("aria-pressed")).toBe("false");
  });

  it("giọng đọc không báo từng từ thì tô theo mốc thời gian ước lượng", () => {
    vi.useFakeTimers();
    const box = mount(buildLively(HTML, LABELS));
    buttons(box)[0]!.click();
    spoken[0]!.onstart!();
    expect(lit(box)).toEqual([]);
    vi.advanceTimersByTime(700);
    expect(lit(box)).toHaveLength(1);
    const first = lit(box)[0];
    vi.advanceTimersByTime(1500);
    expect(lit(box)[0]).not.toBe(first);
  });

  it("giọng khởi động chậm thì mốc ước lượng chỉ tính từ lúc tiếng bắt đầu", () => {
    vi.useFakeTimers();
    const box = mount(buildLively(HTML, LABELS));
    buttons(box)[0]!.click();
    vi.advanceTimersByTime(3000);
    expect(lit(box)).toEqual([]);
    spoken[0]!.onstart!();
    vi.advanceTimersByTime(300);
    expect(lit(box)).toEqual([]);
  });

  it("giọng đọc có báo từng từ thì không chạy mốc ước lượng", () => {
    vi.useFakeTimers();
    const box = mount(buildLively(HTML, LABELS));
    buttons(box)[0]!.click();
    spoken[0]!.onstart!();
    spoken[0]!.onboundary!({ charIndex: 0, name: "word" });
    vi.advanceTimersByTime(5000);
    expect(lit(box)).toEqual(["Could"]);
  });
});
