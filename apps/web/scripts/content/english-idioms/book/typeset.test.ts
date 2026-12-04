// @vitest-environment node
import { describe, expect, it } from "vitest";
import { smartText, typesetHtml } from "./typeset";

describe("chữ in dùng dấu câu của nhà in", () => {
  it("nháy đơn, nháy kép, gạch ngang và dấu ba chấm", () => {
    expect(smartText(`She's the apple of one's eye`)).toBe("She’s the apple of one’s eye");
    expect(smartText(`He said "that's 'the cheese'" ...`)).toBe("He said “that’s ‘the cheese’” …");
    expect(smartText("Lena — she's here")).toBe("Lena – she’s here");
    expect(smartText("the kids' room")).toBe("the kids’ room");
    expect(smartText("(\"chiz\")")).toBe("(“chiz”)");
  });

  it("chỉ đụng chữ: thẻ, thuộc tính, mã QR giữ nguyên; data-title đổi theo chữ", () => {
    const html = `<section data-title="one's eye" style="--accent:#fff"><svg><path d="M0 0'"/></svg><p>one's</p></section>`;
    expect(typesetHtml(html)).toBe(`<section data-title="one’s eye" style="--accent:#fff"><svg><path d="M0 0'"/></svg><p>one’s</p></section>`);
  });

  it("nhìn qua thẻ chữ lồng bên trong, nhưng sang khối mới thì mở nháy lại", () => {
    expect(typesetHtml(`<p>the word <em>chiz</em>'s road, "<mark>big</mark>"</p><p>"New"</p>`)).toBe(`<p>the word <em>chiz</em>’s road, “<mark>big</mark>”</p><p>“New”</p>`);
  });

  it("nháy đã mã hoá thành thực thể cũng được đổi", () => {
    expect(typesetHtml(`<li>&quot;yes&quot; &amp; it&#39;s</li>`)).toBe(`<li>“yes” &amp; it’s</li>`);
  });
});
