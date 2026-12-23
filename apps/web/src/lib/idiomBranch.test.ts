// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildBranch, handleBranchClick, parseCues, segmentFor } from "./idiomBranch";

const VTT = `WEBVTT

00:00:02.000 --> 00:00:05.880
Why is there a couch potato on my sofa?

00:00:06.630 --> 00:00:08.794
couch potato

00:00:13.794 --> 00:00:17.434
You've been lying there watching TV all day.

00:01:19.834 --> 00:01:23.354
Come on!
`;
const film = (n: number) =>
  `<figure><video controls preload="none" data-watch-key="bai${n}" src="/v${n}.mp4"><track kind="captions" src="/t${n}.vtt" srclang="en"></video></figure>`;
const section = (n: number, name: string, meaning: string, withFilm = true) =>
  `<h3>${n}. ${name}</h3>${withFilm ? film(n) : `<figure><img src="/i${n}.webp"></figure>`}<p><strong>${name}</strong> — ${meaning}.</p><p><strong>Examples</strong></p><ul><li>x</li></ul>`;
const HTML = [
  section(1, "couch potato", "someone who watches too much TV"),
  section(2, "lend a hand", "to help someone"),
  section(3, "take it easy", "to relax"),
  section(4, "a piece of cake", "something very easy", false),
].join("");
const LABELS = { ask: "What does “{idiom}” mean?", right: "Yes! Watch the family use it.", wrong: "Not that. Watch what the words say.", show: "Show the meaning", watch: "Watch the scene" };

function mount(html: string) {
  const box = document.createElement("div");
  box.innerHTML = html;
  box.addEventListener("click", (e) => handleBranchClick(e as never));
  document.body.append(box);
  return box;
}
const panels = (box: Element) => Array.from(box.querySelectorAll(".lk-branch"));
const choices = (panel: Element) => Array.from(panel.querySelectorAll<HTMLButtonElement>("button[data-choice]"));
const watch = (panel: Element) => panel.querySelector<HTMLButtonElement>("button.lk-branch-watch")!;
const flush = () => new Promise((r) => setTimeout(r, 0));

let played: number[] = [];
beforeEach(() => {
  played = [];
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, text: async () => VTT })));
  Object.defineProperty(HTMLMediaElement.prototype, "readyState", { configurable: true, get: () => 4 });
  HTMLMediaElement.prototype.play = vi.fn(async function (this: HTMLMediaElement) {
    played.push(this.currentTime);
  });
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("mốc cảnh từ phụ đề", () => {
  it("đọc được mốc giờ, phút, giây", () => {
    expect(parseCues(VTT).map((c) => [c.start, c.end])).toEqual([[2, 5.88], [6.63, 8.794], [13.794, 17.434], [79.834, 83.354]]);
  });
  it("chọn sai: chiếu cảnh nghĩa đen (hết câu đầu); chọn đúng: chiếu từ cảnh giải nghĩa tới hết", () => {
    const cues = parseCues(VTT);
    expect(segmentFor(cues, false)).toEqual({ from: 0, to: 6.38 });
    expect(segmentFor(cues, true)).toEqual({ from: 12.794, to: null });
  });
  it("phụ đề không đủ câu thì chiếu cả phim", () => {
    expect(segmentFor(parseCues("WEBVTT\n"), false)).toEqual({ from: 0, to: null });
  });
});

describe("đoán nghĩa dưới phim", () => {
  it("mỗi mục có phim được một câu đoán với ba nghĩa, đúng một nghĩa là của mục đó; mục chỉ có tranh thì không", () => {
    const box = mount(buildBranch(HTML, LABELS));
    expect(panels(box)).toHaveLength(3);
    const first = panels(box)[0]!;
    expect(first.textContent).toContain("What does “couch potato” mean?");
    expect(choices(first)).toHaveLength(3);
    expect(choices(first).filter((c) => c.dataset.choice === "right").map((c) => c.textContent)).toEqual(["someone who watches too much TV"]);
    expect(new Set(choices(first).map((c) => c.textContent)).size).toBe(3);
  });

  it("nghĩa đúng không nằm mãi một chỗ", () => {
    const box = mount(buildBranch(HTML, LABELS));
    expect(new Set(panels(box).map((p) => choices(p).findIndex((c) => c.dataset.choice === "right"))).size).toBeGreaterThan(1);
  });

  it("dòng nghĩa được che cho tới khi đoán hoặc bấm xem", () => {
    const box = mount(buildBranch(HTML, LABELS));
    const veiled = () => box.querySelectorAll("p[data-veiled]").length;
    expect(veiled()).toBe(3);
    box.querySelector<HTMLButtonElement>("button.lk-unveil")!.click();
    expect(veiled()).toBe(2);
  });

  it("chọn đáp án (đúng hay sai) không tự phát phim, không kéo trang: tiếng bật lên bất chợt làm người học giật mình", async () => {
    const box = mount(buildBranch(HTML, LABELS));
    const panel = panels(box)[0]!;
    const video = box.querySelector("video")!;
    video.scrollIntoView = vi.fn();
    expect(watch(panel).hidden).toBe(true);
    for (const kind of ["wrong", "right"]) {
      choices(panel).find((c) => c.dataset.choice === kind)!.click();
      await flush();
      expect(watch(panel).hidden).toBe(false);
    }
    expect(played).toEqual([]);
    expect(video.scrollIntoView).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("đang xem phim mà chọn đáp án thì phim cứ chiếu tiếp, không nhảy cảnh", () => {
    const box = mount(buildBranch(HTML, LABELS));
    const video = box.querySelector("video")!;
    video.currentTime = 20;
    choices(panels(box)[0]!).find((c) => c.dataset.choice === "wrong")!.click();
    expect(video.currentTime).toBe(20);
    expect(video.pause).not.toHaveBeenCalled();
  });

  it("chọn sai: nói rõ, bấm xem thì chiếu cảnh nghĩa đen rồi dừng đúng chỗ, cho chọn lại", async () => {
    const box = mount(buildBranch(HTML, LABELS));
    const panel = panels(box)[0]!;
    const video = box.querySelector("video")!;
    video.currentTime = 20;
    choices(panel).find((c) => c.dataset.choice === "wrong")!.click();
    watch(panel).click();
    await flush();
    expect(panel.querySelector("[role=status]")!.textContent).toBe(LABELS.wrong);
    expect(played).toEqual([0]);
    video.currentTime = 6.5;
    video.dispatchEvent(new Event("timeupdate"));
    expect(video.pause).toHaveBeenCalled();
    expect(box.querySelectorAll("p[data-veiled]")).toHaveLength(3);
    expect(choices(panel).some((c) => !c.disabled)).toBe(true);
  });

  it("chọn đúng: không viết lại nghĩa ở dưới, bấm xem thì chiếu tiếp từ cảnh giải nghĩa và không tự dừng", async () => {
    const box = mount(buildBranch(HTML, LABELS));
    const panel = panels(box)[0]!;
    const video = box.querySelector("video")!;
    choices(panel).find((c) => c.dataset.choice === "right")!.click();
    watch(panel).click();
    await flush();
    expect(panel.querySelector("[role=status]")!.textContent).toBe(LABELS.right);
    expect(played.at(-1)).toBe(12.794);
    video.currentTime = 100;
    (video.pause as ReturnType<typeof vi.fn>).mockClear();
    video.dispatchEvent(new Event("timeupdate"));
    expect(video.pause).not.toHaveBeenCalled();
    const line = panel.nextElementSibling!;
    expect(line.hasAttribute("data-answered")).toBe(true); // nghĩa đã tô xanh ở trên: CSS ẩn dòng này, chỉ hiện khi in
    expect(line.hasAttribute("data-veiled")).toBe(false);
    expect(box.querySelectorAll("[data-answered]")).toHaveLength(1);
    expect(panel.querySelector("button.lk-unveil")).toBeNull();
    expect(choices(panel).every((c) => c.disabled)).toBe(true);
  });

  it("bấm xem nghĩa thì dòng nghĩa hiện; sau đó chọn đúng thì dòng ấy lại ẩn vì đã thừa", () => {
    const box = mount(buildBranch(HTML, LABELS));
    const panel = panels(box)[0]!;
    const line = panel.nextElementSibling!;
    panel.querySelector<HTMLButtonElement>("button.lk-unveil")!.click();
    expect([line.hasAttribute("data-veiled"), line.hasAttribute("data-answered")]).toEqual([false, false]);
    choices(panel).find((c) => c.dataset.choice === "right")!.click();
    expect(line.hasAttribute("data-answered")).toBe(true);
  });

  it("phim được phát ngay trong cú bấm nút xem, không đợi tải phụ đề (iOS chặn phát trễ)", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    const box = mount(buildBranch(HTML, LABELS));
    const video = box.querySelector("video")!;
    video.currentTime = 20;
    choices(panels(box)[0]!).find((c) => c.dataset.choice === "wrong")!.click();
    watch(panels(box)[0]!).click();
    expect(played).toEqual([0]);
  });

  it("xem cảnh sai rồi chọn đúng và xem ngay: chỉ lần bấm sau điều khiển phim", async () => {
    let answer: (v: unknown) => void = () => undefined;
    const slow = new Promise((r) => (answer = r));
    vi.stubGlobal("fetch", vi.fn(() => slow));
    const box = mount(buildBranch(HTML, LABELS));
    const panel = panels(box)[0]!;
    const video = box.querySelector("video")!;
    choices(panel).find((c) => c.dataset.choice === "wrong")!.click();
    watch(panel).click();
    choices(panel).find((c) => c.dataset.choice === "right")!.click();
    watch(panel).click();
    answer({ ok: true, text: async () => VTT });
    await flush();
    expect(video.currentTime).toBe(12.794);
    (video.pause as ReturnType<typeof vi.fn>).mockClear();
    video.dispatchEvent(new Event("timeupdate"));
    expect(video.pause).not.toHaveBeenCalled();
  });

  it("bài mới có một phim: vẫn có câu đoán, nghĩa nhiễu lấy từ các mục chưa có phim", () => {
    const one = [section(1, "couch potato", "someone who watches too much TV"), section(2, "lend a hand", "to help someone", false), section(3, "take it easy", "to relax", false)].join("");
    const box = mount(buildBranch(one, LABELS));
    expect(panels(box)).toHaveLength(1);
    expect(choices(panels(box)[0]!).map((c) => c.textContent).sort()).toEqual(["someone who watches too much TV", "to help someone", "to relax"]);
    expect(box.querySelectorAll("p[data-veiled]")).toHaveLength(1);
  });

  it("bài không có phim thì giữ nguyên từng ký tự; lesson chỉ một nghĩa thì không dựng câu đoán", () => {
    const noFilm = section(1, "a piece of cake", "easy", false);
    expect(buildBranch(noFilm, LABELS)).toBe(noFilm);
    const alone = section(1, "couch potato", "x");
    expect(buildBranch(alone, LABELS)).toBe(alone);
  });
});
