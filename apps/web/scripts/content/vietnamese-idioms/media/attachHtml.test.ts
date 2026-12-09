import { describe, expect, it } from "vitest";
import { figure, filmFigure, hasFilm, insertAfterHeading } from "./attachHtml";

const html = `<h2 id="muc-sau-cau">Sáu câu</h2><h3 id="muc-1-co-cong-mai-sat">1. Có công mài sắt</h3><p>a</p><h3 id="muc-2-an-qua">2. Ăn quả nhớ kẻ trồng cây</h3><p>b</p>`;

describe("insertAfterHeading", () => {
  it("chèn ảnh ngay sau tiêu đề đúng mục, không đụng mục khác", () => {
    const out = insertAfterHeading(html, 2, "/u/2.webp", figure("/u/2.webp", "Minh hoạ: Ăn quả"))!;
    expect(out.indexOf("</h3><figure")).toBe(out.indexOf("nhớ kẻ trồng cây</h3>") + "nhớ kẻ trồng cây".length);
    expect(out).toContain('alt="Minh hoạ: Ăn quả"');
    expect(out.match(/<figure/g)).toHaveLength(1);
    expect(out.indexOf("<figure")).toBeGreaterThan(out.indexOf("muc-2-"));
  });
  it("chạy lại không chèn trùng", () => {
    const once = insertAfterHeading(html, 1, "/u/1.webp", figure("/u/1.webp", "x"))!;
    expect(insertAfterHeading(once, 1, "/u/1.webp", figure("/u/1.webp", "x"))).toBe(once);
  });
  it("ảnh vẽ lại thì thay tranh cũ, không chèn thêm", () => {
    const first = insertAfterHeading(html, 1, "/u/old.webp", figure("/u/old.webp", "Minh hoạ: A"))!;
    const again = insertAfterHeading(first, 1, "/u/new.webp", figure("/u/new.webp", "Minh hoạ: A"))!;
    expect(again).toContain("/u/new.webp");
    expect(again).not.toContain("/u/old.webp");
    expect(again.match(/<figure/g)).toHaveLength(1);
    expect(again).toContain("<p>a</p>");
  });
  it("phim thay tranh minh hoạ của mục, ảnh tranh làm ảnh bìa, chạy lại không đổi", () => {
    const pic = insertAfterHeading(html, 1, "/u/s01.webp", figure("/u/s01.webp", "Minh hoạ: A"))!;
    const fig = filmFigure("/v/v01.mp4", "/u/s01.webp", "v01", "Phim: A");
    const once = insertAfterHeading(pic, 1, "/v/v01.mp4", fig)!;
    expect(once).toContain('<video controls playsinline preload="none" poster="/u/s01.webp" data-watch-key="v01" data-picture="/u/s01.webp" src="/v/v01.mp4"');
    expect(once).not.toContain("<img");
    expect(once.match(/<figure/g)).toHaveLength(1);
    expect(insertAfterHeading(once, 1, "/v/v01.mp4", fig)).toBe(once);
    // công cụ gắn ảnh chạy lại sau khi đã có phim: URL tranh nằm trong poster nên không chèn tranh lần nữa
    expect(insertAfterHeading(once, 1, "/u/s01.webp", figure("/u/s01.webp", "Minh hoạ: A"))).toBe(once);
  });
  it("phim dựng lại thì thay phim cũ của mục", () => {
    const first = insertAfterHeading(html, 2, "/v/old.mp4", filmFigure("/v/old.mp4", "/u/s02.webp", "v02", "Phim: B"))!;
    const again = insertAfterHeading(first, 2, "/v/new.mp4", filmFigure("/v/new.mp4", "/u/s02.webp", "v02", "Phim: B"))!;
    expect(again).toContain("/v/new.mp4");
    expect(again).not.toContain("/v/old.mp4");
    expect(again.match(/<figure/g)).toHaveLength(1);
    expect(again).toContain("<p>b</p>");
    expect(hasFilm(again, 2)).toBe(true);
    expect(hasFilm(again, 1)).toBe(false);
    expect(hasFilm(insertAfterHeading(html, 1, "/u/s01.webp", figure("/u/s01.webp", "Minh hoạ: A"))!, 1)).toBe(false);
  });
  it("không có tiêu đề thì trả null; escape chữ trong alt", () => {
    expect(insertAfterHeading(html, 7, "/u", "<x>")).toBeNull();
    expect(figure("/u", 'a "b" <c>')).toContain('alt="a &quot;b&quot; &lt;c&gt;"');
  });
});
