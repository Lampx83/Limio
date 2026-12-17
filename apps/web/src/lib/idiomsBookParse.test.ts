import { describe, expect, it } from "vitest";
import { parseBookIdiom } from "./idiomsBookParse";

// Rút gọn từ bài thật (Lesson 6, limio.vn): giữ nguyên các thẻ mà parser dựa vào, bỏ kiểu dáng.
const LESSON = `<h2 id="muc-bon-thanh-ngu">Six idioms</h2>
<h3 id="muc-1-foot-the-bill" style="x">1. foot the bill</h3><p data-ipa="1" lang="en-fonipa">/ˌfʊt ðə ˈbɪl/</p>
<figure><video controls poster="/api/lesson-media/images/p.jpg" data-picture="/api/lesson-media/images/a.webp" src="/api/lesson-media/videos/f.mp4"><track kind="captions" src="/api/lesson-media/transcripts/c.vtt" srclang="en"></video></figure>
<p><audio controls src="/api/lesson-media/videos/au.mp4"></audio></p>
<p><strong>foot the bill</strong> — pay for something, especially something expensive.</p>
<p><strong>Register:</strong> <em>informal · verb phrase</em></p>
<p><strong>Examples</strong></p><ul><li>My grandparents offered to foot the bill for our family vacation.</li><li>The company will foot the bill for all the new office computers.</li></ul>
<figure><img src="/api/lesson-media/images/a.webp" alt="foot the bill"></figure>
<aside><div>💡 Practice tip</div><div>Look for the person who ends up paying. We often say "foot the bill for" something.</div></aside>
<aside data-nguon-goc="chu"><div>🔎 Behind the words: The foot at the bottom of a list</div><figure data-nguon-tranh="1"><img src="/x.webp" alt="The foot at the bottom of a list"></figure><p>To foot the bill means to pay for something, often a large amount.</p><p>This phrase describes taking responsibility for that final number &amp; more.</p><p>Sources: <a href="https://en.wiktionary.org/wiki/foot_the_bill">Wiktionary</a></p></aside>
<h3 id="muc-2-out-of-shape">2. out of shape</h3><p data-ipa="1">/aʊt əv ʃeɪp/</p>
<p><strong>out of shape</strong> — physically unfit.</p><p><strong>Examples</strong></p><ul><li>I am out of shape.</li></ul>`;

describe("parseBookIdiom", () => {
  it("lấy tên, phiên âm, nghĩa, ví dụ, loại cụm, mẹo và chuyện nguồn gốc của một thành ngữ", () => {
    const x = parseBookIdiom(LESSON, "muc-1-foot-the-bill")!;
    expect(x.name).toBe("foot the bill");
    expect(x.ipa).toBe("/ˌfʊt ðə ˈbɪl/");
    expect(x.meaning).toBe("pay for something, especially something expensive");
    expect(x.examples).toEqual(["My grandparents offered to foot the bill for our family vacation.", "The company will foot the bill for all the new office computers."]);
    expect(x.register).toBe("informal · verb phrase");
    expect(x.tip).toBe('Look for the person who ends up paying. We often say "foot the bill for" something.');
    expect(x.origin).toEqual({
      title: "The foot at the bottom of a list",
      paragraphs: ["To foot the bill means to pay for something, often a large amount.", "This phrase describes taking responsibility for that final number & more."],
      sources: [{ name: "Wiktionary", url: "https://en.wiktionary.org/wiki/foot_the_bill" }],
    });
    expect(x.picture).toBe("/api/lesson-media/images/a.webp");
    expect(x.film?.src).toBe("/api/lesson-media/videos/f.mp4");
  });

  it("thành ngữ thiếu phim, mẹo, nguồn gốc vẫn đọc được, phần thiếu là null", () => {
    const x = parseBookIdiom(LESSON, "muc-2-out-of-shape")!;
    expect(x).toMatchObject({ name: "out of shape", meaning: "physically unfit", register: null, tip: null, origin: null, film: null, audio: null });
    expect(x.examples).toEqual(["I am out of shape."]);
  });

  it("phần của cụm trước không lẫn sang cụm sau (mẹo, nguồn gốc của cụm 1 không thuộc cụm 2)", () => {
    expect(parseBookIdiom(LESSON, "muc-2-out-of-shape")!.origin).toBeNull();
  });

  it("mục không có trong bài → null", () => {
    expect(parseBookIdiom(LESSON, "muc-9-khong-co")).toBeNull();
  });
});
