import { describe, expect, it } from "vitest";
import { idiomCells, idiomKey, splitSections } from "./idiomContentCheck";

const LONG = "This idiom means that something sounds simple when you say it, but it is really hard when you try to do it. People use it about plans.";
const HTML =
  `<h2>Six idioms</h2>` +
  `<h3 id="muc-1">1. easier said than done</h3><audio controls src="/a/1.mp4">Your browser cannot play this audio.</audio><p>${LONG}</p>` +
  `<h3 id="muc-4">4. don’t judge a book by its cover</h3><audio src="/a/4.mp4"></audio><img src="/i/4.webp" alt=""><p>short</p>`;

describe("idiomContentCheck", () => {
  it("tách mục theo tên thành ngữ, nháy cong khớp nháy thẳng", () => {
    const s = splitSections(HTML);
    expect([...s.keys()]).toEqual(["easier said than done", "don't judge a book by its cover"]);
    expect(s.has(idiomKey("Don't judge a book by its cover"))).toBe(true);
  });

  it("đủ chữ, có audio, thiếu tranh", () => {
    const s = splitSections(HTML).get("easier said than done");
    const c = idiomCells({ meaning: "hard to do", example: "Losing weight is easier said than done.", situation: "A manager…", audioUrl: "/v.mp4" }, s);
    expect(c.chu!.state).toBe("done");
    expect(c.audio).toMatchObject({ state: "done", href: "/a/1.mp4" });
    expect(c.tranh!.state).toBe("todo");
  });

  it("chữ thiếu phần nào thì nói rõ; tranh có thì bấm được", () => {
    const s = splitSections(HTML).get("don't judge a book by its cover");
    const c = idiomCells({ meaning: "x", example: "" }, s);
    expect(c.chu).toEqual({ state: "partial", detail: "thiếu ví dụ, tình huống, lời giải thích trong bài" });
    expect(c.tranh).toMatchObject({ state: "done", href: "/i/4.webp" });
  });

  it("không có trong bài thì cả ba ô là chưa làm", () => {
    const c = idiomCells(undefined, undefined);
    expect(Object.values(c).every((x) => x.state === "todo")).toBe(true);
  });
});
