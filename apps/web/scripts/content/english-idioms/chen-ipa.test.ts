import { describe, expect, it } from "vitest";
import { insertIpa } from "./chen-ipa";
import ipa from "./ipa-book1.json";

const lesson = '<h3 id="muc-1-lend-a-hand">1. lend a hand</h3><figure>x</figure><p><strong>lend a hand</strong> — to help someone.</p><h3 id="muc-2-don-t-get">2. don’t get your hopes up</h3><p>b</p><h2 id="muc-on-nhanh">Quick review</h2>';

describe("chèn phát âm IPA dưới tên thành ngữ", () => {
  it("đặt ngay sau tiêu đề, khớp cả dấu nháy cong", () => {
    const { html, added, missing } = insertIpa(lesson, ipa);
    expect(added).toEqual(["lend a hand", "don’t get your hopes up"]);
    expect(missing).toEqual([]);
    expect(html).toContain('1. lend a hand</h3><p data-ipa="1" lang="en-fonipa"');
    expect(html).toContain(">/ˌlend ə ˈhænd/</p><figure>");
    expect(html).toContain(">/ˌdoʊnt ˌɡet jʊr ˈhoʊps ʌp/</p>");
  });

  it("chạy lại thì thay dòng cũ, không nhân đôi", () => {
    const once = insertIpa(lesson, ipa).html;
    expect(insertIpa(once, ipa).html).toBe(once);
  });

  it("thành ngữ chưa có IPA thì báo thiếu, không chèn", () => {
    const { missing, html } = insertIpa('<h3 id="muc-1-x">1. spill the tea</h3>', ipa);
    expect(missing).toEqual(["spill the tea"]);
    expect(html).not.toContain("data-ipa");
  });

  it("đủ IPA cho cả 30 thành ngữ Book 1, đều nằm giữa hai dấu gạch chéo", () => {
    const v = Object.entries(ipa).filter(([k]) => !k.startsWith("_"));
    expect(v).toHaveLength(30);
    for (const [, s] of v) expect(s).toMatch(/^\/[^/]+\/$/);
  });
});
