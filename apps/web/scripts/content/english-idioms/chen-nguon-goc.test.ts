import { describe, expect, it } from "vitest";
import { insertOrigins, type Origin } from "./chen-nguon-goc";

const origin: Origin = { nhan: "from bird hunting", doan: ["People beat the bushes to rouse the birds."], nguon: [["The Phrase Finder", "https://example.org/bush"]] };
const lesson = '<h3 id="muc-1-lend-an-ear">1. lend an ear</h3><p>a</p><h3 id="muc-2-beat-around-the-bush">2. beat around the bush</h3><p>b</p><h2 id="muc-on-nhanh">Quick review</h2>';

describe("chèn hộp nguồn gốc vào bài", () => {
  it("bài tiếng Anh dùng nhãn tiếng Anh, đặt cuối đúng mục thành ngữ", () => {
    const { html, added } = insertOrigins(lesson, { "beat around the bush": origin }, "en");
    expect(added).toEqual(["beat around the bush"]);
    expect(html).toContain("📜 Origin: from bird hunting</div>");
    expect(html).toContain('>Sources: <a href="https://example.org/bush"');
    expect(html).not.toMatch(/Nguồn/);
    expect(html.indexOf("data-nguon-goc")).toBeGreaterThan(html.indexOf("<p>b</p>"));
    expect(html.indexOf("data-nguon-goc")).toBeLessThan(html.indexOf('id="muc-on-nhanh"'));
  });

  it("không nêu ngôn ngữ thì giữ nhãn tiếng Việt như cũ", () => {
    expect(insertOrigins(lesson, { "lend an ear": origin }).html).toContain("📜 Nguồn gốc: from bird hunting");
  });

  it("chạy lại thì thay hộp cũ, không nhân đôi", () => {
    const once = insertOrigins(lesson, { "lend an ear": origin }, "en").html;
    expect(insertOrigins(once, { "lend an ear": origin }, "en").html).toBe(once);
  });
});
