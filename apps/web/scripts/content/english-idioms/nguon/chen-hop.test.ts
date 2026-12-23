import { describe, expect, it } from "vitest";
import { addBoxes, boxHtml, dropRepeatedMore, moreHtml, type Entry } from "./chen-hop";

const history: Entry = {
  origin: { kind: "history", title: "Breaking ice for boats", paragraphs: ["Long ago people broke real ice.", "An early example is from 1579."], sources: [["The Phrase Finder", "https://www.phrases.org.uk/meanings/break-the-ice.html"]] },
  more: { label: "Wiktionary: break the ice", url: "https://en.wiktionary.org/wiki/break_the_ice" },
};
const words: Entry = {
  origin: { kind: "words", title: "A hand you can lend", paragraphs: ["To lend means to give for a short time."], sources: [["Wiktionary", "https://en.wiktionary.org/wiki/lend_a_hand"]] },
};
const lesson =
  '<h2 id="muc-bon-thanh-ngu">Six idioms</h2>' +
  '<h3 id="muc-1-break-the-ice" style="x">1. break the ice</h3><p>a</p><aside><div>💡 Practice tip</div></aside>' +
  '<h3 id="muc-2-lend-a-hand" style="x">2. lend a hand</h3><p>b</p>' +
  '<h2 id="muc-on-nhanh">Quick review</h2><p>q</p>';

describe("hộp nguồn gốc và Read more (hàm thuần)", () => {
  it("hộp «Did you know?» và «Behind the words» đúng khuôn của Book 1", () => {
    const a = boxHtml(history.origin!);
    expect(a).toContain('<aside data-nguon-goc="1" style="border-left:4px solid rgba(180,120,40,.65)');
    expect(a).toContain("📜 Did you know? Breaking ice for boats</div>");
    expect(a).toContain("<p style=\"font-size:1.25rem;line-height:1.8;margin:.35rem 0\">Long ago people broke real ice.</p>");
    expect(a).toContain('>Sources: <a href="https://www.phrases.org.uk/meanings/break-the-ice.html" target="_blank" rel="noopener noreferrer">The Phrase Finder</a></p></aside>');
    const b = boxHtml(words.origin!);
    expect(b).toContain('data-nguon-goc="chu"');
    expect(b).toContain("🔎 Behind the words: A hand you can lend</div>");
  });

  it("hộp có tranh thì tranh nằm ngay dưới tiêu đề hộp, trước chữ", () => {
    const a = boxHtml({ ...history.origin!, image: "/api/lesson-media/images/x-1.webp" });
    expect(a).toContain('<figure data-nguon-tranh="1"');
    expect(a).toContain('<img src="/api/lesson-media/images/x-1.webp" alt="Breaking ice for boats" loading="lazy"');
    expect(a.indexOf("</div><figure")).toBeGreaterThan(0);
    expect(a.indexOf("<figure")).toBeLessThan(a.indexOf("Long ago people broke"));
    expect(boxHtml(history.origin!)).not.toContain("<figure");
  });

  it("chạy lại với tranh thì thay hộp cũ, không nhân đôi tranh", () => {
    const once = addBoxes(lesson, { "break the ice": { ...history, origin: { ...history.origin!, image: "/a.webp" } } }).html;
    const twice = addBoxes(once, { "break the ice": { ...history, origin: { ...history.origin!, image: "/b.webp" } } }).html;
    expect(twice.match(/<figure data-nguon-tranh/g)).toHaveLength(1);
    expect(twice).toContain("/b.webp");
    expect(twice).not.toContain("/a.webp");
  });

  it("chữ trong hộp được thoát ký tự HTML", () => {
    const e = boxHtml({ ...history.origin!, title: "R&D <b>", paragraphs: ['He said "hi" & left'] });
    expect(e).toContain("R&amp;D &lt;b&gt;");
    expect(e).toContain("He said &quot;hi&quot; &amp; left");
  });

  it("dòng Read more trỏ đến Wiktionary", () => {
    expect(moreHtml(history.more!)).toBe(
      '<p data-parity="more" style="margin:.5rem 0 0;font-size:.95rem">📖 <b>Read more:</b> <a href="https://en.wiktionary.org/wiki/break_the_ice" target="_blank" rel="noopener noreferrer">Wiktionary: break the ice</a></p>',
    );
  });

  it("hộp nằm cuối đúng mục của thành ngữ, sau Practice tip; hộp đã có nguồn thì không thêm Read more", () => {
    const { html, added } = addBoxes(lesson, { "break the ice": history, "lend a hand": words });
    expect(added).toEqual(["break the ice", "lend a hand"]);
    const first = html.indexOf('data-nguon-goc="1"');
    expect(first).toBeGreaterThan(html.indexOf("Practice tip"));
    expect(first).toBeLessThan(html.indexOf('id="muc-2-lend-a-hand"'));
    expect(html).not.toContain("Read more:");
    const second = html.indexOf('data-nguon-goc="chu"');
    expect(second).toBeGreaterThan(html.indexOf('id="muc-2-lend-a-hand"'));
    expect(second).toBeLessThan(html.indexOf('id="muc-on-nhanh"'));
  });

  it("bài cũ có cả hộp lẫn Read more: chỉ gỡ dòng Read more của mục có hộp kèm nguồn, chữ khác giữ nguyên", () => {
    const ar = '<p data-parity="ar">AR line</p>';
    const old = lesson
      .replace("</aside>", `</aside>${boxHtml(history.origin!)}${moreHtml(history.more!)}${ar}`)
      .replace("<p>b</p>", `<p>b</p>${moreHtml(history.more!)}`);
    const once = dropRepeatedMore(old);
    expect(once.dropped).toBe(1);
    expect(once.html).toBe(
      lesson.replace("</aside>", `</aside>${boxHtml(history.origin!)}${ar}`).replace("<p>b</p>", `<p>b</p>${moreHtml(history.more!)}`),
    );
    expect(dropRepeatedMore(once.html)).toEqual({ html: once.html, dropped: 0 });
  });

  it("hộp không có đường dẫn nguồn thì vẫn giữ Read more", () => {
    const old = lesson.replace("<p>b</p>", `<p>b</p><aside data-nguon-goc="1"><p>tay</p></aside>${moreHtml(history.more!)}`);
    expect(dropRepeatedMore(old)).toEqual({ html: old, dropped: 0 });
  });

  it("chạy lại không nhân đôi, và chạy với dữ liệu mới thì thay hộp cũ", () => {
    const once = addBoxes(lesson, { "break the ice": history, "lend a hand": words }).html;
    expect(addBoxes(once, { "break the ice": history, "lend a hand": words }).html).toBe(once);
    const changed = addBoxes(once, { "break the ice": { ...history, origin: { ...history.origin!, title: "New title" } }, "lend a hand": words }).html;
    expect(changed).toContain("Did you know? New title");
    expect(changed).not.toContain("Breaking ice for boats");
    expect(changed.match(/data-nguon-goc=/g)).toHaveLength(2);
  });

  it("thành ngữ không có dữ liệu thì mục giữ nguyên (kể cả hộp cũ làm tay)", () => {
    const hand = lesson.replace("<p>b</p>", '<p>b</p><aside data-nguon-goc="1" style="x">tay</aside>');
    const { html, added } = addBoxes(hand, { "break the ice": history });
    expect(added).toEqual(["break the ice"]);
    expect(html).toContain('<aside data-nguon-goc="1" style="x">tay</aside>');
  });

  it("thành ngữ có dữ liệu nhưng nay không còn hộp (bị soát loại) thì hộp cũ bị gỡ, Read more giữ lại", () => {
    const once = addBoxes(lesson, { "break the ice": history, "lend a hand": words }).html;
    const { html } = addBoxes(once, { "break the ice": { more: history.more }, "lend a hand": words });
    expect(html).not.toContain("Breaking ice for boats");
    expect(html).toContain("Read more:");
    expect(html.match(/data-nguon-goc=/g)).toHaveLength(1);
  });

  it("chỉ có Read more (không có hộp) vẫn thêm được, và dòng AR cũ được giữ", () => {
    const withAr = lesson.replace("<p>a</p>", '<p>a</p><p data-parity="ar">AR line</p>');
    const { html } = addBoxes(withAr, { "break the ice": { more: history.more } });
    expect(html).toContain('<p data-parity="ar">AR line</p>');
    expect(html).not.toContain("data-nguon-goc");
    expect(html).toContain("Read more:");
  });

  it("tên thành ngữ khác chữ hoa, dấu nháy cong vẫn khớp", () => {
    const l = '<h3 id="muc-1-go-dutch">1. go Dutch</h3><p>a</p><h3 id="muc-2-x">2. one’s own</h3><p>b</p>';
    const { added } = addBoxes(l, { "go dutch": words, "one's own": words });
    expect(added).toEqual(["go Dutch", "one’s own"]);
  });
});
