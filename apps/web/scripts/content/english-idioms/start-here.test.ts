import { describe, expect, it } from "vitest";
import { startHereHtml } from "./start-here";

const S = ' style="x"';
const KHUON =
  `<nav${S}><div>In this lesson</div><ol>` +
  [["muc-khoa-hoc-nay-danh-cho-ai", "Who this course is for"], ["muc-lam-quen-voi-nha-rosie", "Meet Rosie's family"], ["muc-thanh-ngu-la-gi-va-vi-sao-kho", "What an idiom is"], ["muc-cach-hoc", "How to study"]]
    .map(([id, t], i) => `<li${S}><span${S}>${i + 1}</span><a href="#${id}">${t}</a></li>`)
    .join("") +
  `</ol></nav>` +
  `<h2 id="muc-khoa-hoc-nay-danh-cho-ai"${S}><span${S}>1</span><span>Who this course is for</span></h2><p${S}>You can already read.</p>` +
  `<h2 id="muc-lam-quen-voi-nha-rosie"${S}><span${S}>2</span><span>Meet Rosie's family</span></h2><p>Eight faces</p><div data-nha-rosie="1"><figure>Rosie</figure></div>` +
  `<h2 id="muc-thanh-ngu-la-gi-va-vi-sao-kho"${S}><span${S}>3</span><span>What an idiom is</span></h2><p>An idiom.</p>` +
  `<h2 id="muc-cach-hoc"${S}><span${S}>4</span><span>How to study</span></h2><ol><li><strong>Practice (11 minutes):</strong> 19 questions with answers and explanations straight away.</li></ol>`;

describe("Start here của Book N", () => {
  const html = startHereHtml(KHUON, 2, "Out and About");

  it("bỏ mục nhân vật khi chưa có dàn nhân vật riêng của Book", () => {
    expect(html).not.toContain("Rosie");
    expect(html).not.toContain("data-nha-rosie");
    expect(html).not.toContain("muc-lam-quen-voi-nha-rosie");
  });

  it("đánh số lại mục lục và tiêu đề liên tục 1, 2, 3", () => {
    const nav = [...html.slice(0, html.indexOf("</nav>")).matchAll(/<li[^>]*><span[^>]*>(\d+)<\/span>/g)].map((m) => m[1]);
    const h2 = [...html.matchAll(/<h2 id="muc-[^"]*"[^>]*><span[^>]*>(\d+)<\/span>/g)].map((m) => m[1]);
    expect(nav).toEqual(["1", "2", "3"]);
    expect(h2).toEqual(["1", "2", "3"]);
  });

  it("nói rõ đây là Book nào và không cần đã đọc Book trước", () => {
    expect(html).toContain("Book 2: Out and About");
    expect(html).toContain("don’t need to have read the earlier Books");
    expect(html.indexOf("Book 2: Out and About")).toBeGreaterThan(html.indexOf("Who this course is for</span></h2>"));
  });

  it("không khẳng định số câu hỏi của Bài 1 cho Book khác", () => {
    expect(html).not.toContain("19 questions");
  });

  it("có dàn nhân vật riêng thì thay vào đúng chỗ, mục lục giữ nguyên", () => {
    const withCast = startHereHtml(KHUON, 3, "Taking Chances", { cast: `<h2 id="muc-lam-quen-voi-nha-rosie"${S}><span${S}>2</span><span>Meet the cast</span></h2><p>Ivy</p>` });
    expect(withCast).toContain("<p>Ivy</p>");
    expect(withCast).not.toContain("Eight faces");
    expect([...withCast.matchAll(/<h2 id="muc-[^"]*"[^>]*><span[^>]*>(\d+)</g)].map((m) => m[1])).toEqual(["1", "2", "3", "4"]);
  });

  it("khuôn sai thì báo lỗi, không im lặng", () => {
    expect(() => startHereHtml("<p>khác</p>", 2, "x")).toThrow();
  });
});
