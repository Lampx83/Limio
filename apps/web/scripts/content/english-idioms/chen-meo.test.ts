import { describe, expect, it } from "vitest";
import { insertTips } from "./chen-meo";

const head = (n: number, name: string) => `<h3 id="muc-${n}-x" style="a">${n}. ${name}</h3>`;

describe("insertTips", () => {
  it("thêm hộp vào cuối mục chưa có, để yên mục đã có", () => {
    const html = head(1, "a") + "<p>một</p>" + head(2, "b") + "<aside><div>💡 Practice Tip</div></aside>";
    const out = insertTips(html, { a: "Tip A", b: "Tip B" });
    expect(out.added).toEqual(["a"]);
    expect(out.html).toContain("<p>một</p><aside");
    expect(out.html.indexOf("Tip A")).toBeLessThan(out.html.indexOf('id="muc-2-'));
    expect(out.html).not.toContain("Tip B");
  });

  it("mục cuối: hộp nằm trước tiêu đề phần sau", () => {
    const out = insertTips(head(1, "a") + "<p>x</p><h2>Quick review</h2>", { a: "Tip A" });
    expect(out.html.indexOf("Tip A")).toBeLessThan(out.html.indexOf("<h2>"));
  });

  it("khớp tên có dấu nháy mã hoá, báo cụm không có mẹo", () => {
    const out = insertTips(head(1, "tear one&#x27;s hair out") + head(2, "zz"), { "tear one's hair out": "Pull <hair>" });
    expect(out.added).toEqual(["tear one's hair out"]);
    expect(out.missing).toEqual(["zz"]);
    expect(out.html).toContain("Pull &lt;hair&gt;");
  });

  it("chạy lại không thêm lần hai", () => {
    const once = insertTips(head(1, "a"), { a: "Tip A" }).html;
    expect(insertTips(once, { a: "Tip A" }).html).toBe(once);
  });
});
