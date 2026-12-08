import { describe, expect, it } from "vitest";
import { buildPages, loadSource } from "./vi-book";

const src = loadSource();
const idiomPage = (pages: { body?: string; cls?: string }[], n: number) =>
  pages.find((p) => p.cls === "vi-idiom" && p.body?.includes(`assets/s${String(n).padStart(2, "0")}.webp"`));

describe("sách lật Thành ngữ Việt: phim", () => {
  it("thành ngữ có phim thì tranh thành khung phim bấm được, chưa có phim thì vẫn là tranh", () => {
    const { pages, missing } = buildPages(src, () => true, (n) => n === 1);
    expect(missing).toEqual([]);
    expect(idiomPage(pages, 1)!.body).toContain('<figure class="vi-film" data-video="v01" data-onpage><img class="vi-pic');
    expect(idiomPage(pages, 2)!.body).not.toContain("data-video");
    expect(pages.filter((p) => p.body?.includes("data-video="))).toHaveLength(1);
  });

  it("không khai phim thì không có khung phim nào", () => {
    const { pages } = buildPages(src, () => true);
    expect(pages.some((p) => p.body?.includes("data-video"))).toBe(false);
  });

  it("chưa có tranh thì không đặt phim lên ô trống", () => {
    const { pages } = buildPages(src, (f) => f !== "s01.webp", () => true);
    expect(pages.some((p) => p.body?.includes('data-video="v01"'))).toBe(false);
  });
});
