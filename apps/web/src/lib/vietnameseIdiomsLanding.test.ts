import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { courseLanding } from "./courseLanding";
import { VI_IDIOMS_COPY as c, VI_IDIOMS_PATH, VI_IDIOMS_SHARE_IMAGE } from "./vietnameseIdiomsLanding";

const pub = (p: string) => join(__dirname, "../../public", p);

describe("vietnameseIdiomsLanding", () => {
  it("không chữ nào trống", () => {
    const empties: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (typeof v === "string") { if (!v.trim()) empties.push(path); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, `${path}.${k}`));
    };
    // Cốm (chó) không có câu cửa miệng nên «says» được phép trống.
    walk({ ...c, family: c.family.map(({ says: _s, ...m }) => m) }, "copy");
    expect(empties).toEqual([]);
  });
  it("tiêu đề ≤ 52 ký tự, mô tả ≤ 160 và có từ khoá", () => {
    expect(c.metaTitle.length).toBeLessThanOrEqual(52);
    expect(c.metaDescription.length).toBeLessThanOrEqual(160);
    expect(c.metaTitle.toLowerCase()).toContain("vietnamese idioms");
  });
  it("30 thành ngữ, 5 bài, sáu thành ngữ nếm thử", () => {
    expect(c.stats.map((s) => s.n)).toEqual(["30", "5", "30"]);
    expect(c.lessons).toHaveLength(5);
    expect(c.taste).toHaveLength(6);
    expect(c.inside).toHaveLength(4);
  });
  it("đáp án quiz là câu đầu và có trong danh sách", () => {
    expect(c.demo.quizOptions[0]).toBe("Học một biết mười");
  });
  it("mọi ảnh và phim của trang có trong public/brand/vi-idioms", () => {
    const files = [
      VI_IDIOMS_SHARE_IMAGE,
      "/brand/vi-idioms/film-an-khong-ngoi-roi.mp4",
      "/brand/vi-idioms/film-an-khong-ngoi-roi.jpg",
      ...c.family.map((m) => `/brand/vi-idioms/family-${m.img}.webp`),
      ...c.taste.map((t) => `/brand/vi-idioms/taste-${t.img}.webp`),
      ...c.moreFilms.map((f) => `/brand/vi-idioms/film-more-${f.img}.webp`),
    ];
    expect(files.filter((f) => !existsSync(pub(f)))).toEqual([]);
  });
  it("trang khoá trỏ sang trang giới thiệu", () => {
    expect(courseLanding("vietnamese-idioms", "vi")).toEqual({ path: VI_IDIOMS_PATH, image: VI_IDIOMS_SHARE_IMAGE });
    expect(courseLanding("english-idioms", "en")?.path).toBe("/english-idioms");
    expect(courseLanding("hsk-1-goc", "vi")).toBeNull();
  });
});
