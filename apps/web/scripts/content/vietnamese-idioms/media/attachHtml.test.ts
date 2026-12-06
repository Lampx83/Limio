import { describe, expect, it } from "vitest";
import { figure, insertAfterHeading } from "./attachHtml";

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
  it("không có tiêu đề thì trả null; escape chữ trong alt", () => {
    expect(insertAfterHeading(html, 7, "/u", "<x>")).toBeNull();
    expect(figure("/u", 'a "b" <c>')).toContain('alt="a &quot;b&quot; &lt;c&gt;"');
  });
});
