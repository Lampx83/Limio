import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CAST, rewriteCast } from "./cast12";

const fig = (alt: string, src: string) =>
  `<figure style="margin:0"><img src="${src}" alt="${alt}"><figcaption><strong style="display:block;font-size:1.2rem">${alt}</strong></figcaption></figure>`;
// bài mở đầu cũ: 8 người, có cô Harper, chưa có Oscar, Alfie, June, Joe, Marmalade
const OLD = ["Rosie", "Grandpa Arthur", "Claire", "Ben", "Leo", "Ms. Harper", "Mr. Pike", "Biscuit"];
const intro = `<p>Eight faces you meet in the films:</p><div data-nha-rosie="1" style="display:grid">${OLD.map((n) => fig(n, `/old/${n}.jpg`)).join("")}</div><h2>next</h2>`;

describe("khối nhân vật 12 người", () => {
  it("từ 8 người thành 12, bỏ cô Harper, đủ tên và thứ tự", () => {
    const out = rewriteCast(intro, (k) => `/new/${k}.jpg`);
    const names = [...out.matchAll(/<strong style="display:block;font-size:1\.2rem">([^<]+)<\/strong>/g)].map((m) => m[1]);
    expect(names).toEqual(CAST.map((p) => p.name));
    expect(out).not.toContain("Harper");
    expect(out).toContain("Twelve faces you meet in the films:");
    expect(out).toContain('src="/new/oscar.jpg"');
    expect(out).toContain("<h2>next</h2>");
  });
  it("ảnh người đã có giữ nguyên đường dẫn cũ", () => {
    const out = rewriteCast(intro, (k) => `/new/${k}.jpg`);
    expect(out).toContain('src="/old/Rosie.jpg"');
    expect(out).not.toContain("/new/rosie.jpg");
  });
  it("chạy lại không đổi", () => {
    const once = rewriteCast(intro, (k) => `/new/${k}.jpg`);
    expect(rewriteCast(once, () => "")).toBe(once);
  });
  it("tệp nguồn sách đã có đủ 12 người", () => {
    const source = JSON.parse(readFileSync(join(__dirname, "book/source/book1.json"), "utf8")) as { lessons: { items: { payload?: { html?: string } }[] }[] };
    const html = source.lessons[0]!.items.map((i) => i.payload?.html ?? "").find((h) => h.includes("data-nha-rosie"))!;
    expect(rewriteCast(html, () => "")).toBe(html);
  });
});
