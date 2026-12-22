import { describe, expect, it } from "vitest";
import { coverImg, coverThumb } from "./coverImage";

describe("coverThumb", () => {
  it("ảnh trong kho bìa thì xin bản thu nhỏ, không nối thêm tham số cũ", () => {
    expect(coverThumb("/api/course-covers/c1-ab12.png", 480)).toBe("/api/course-covers/c1-ab12.png?w=480");
    expect(coverThumb("/api/course-covers/c1-ab12.png?v=2", 960)).toBe("/api/course-covers/c1-ab12.png?w=960");
  });

  it("GIF, ảnh ngoài và tệp tĩnh giữ nguyên", () => {
    for (const u of ["/api/course-covers/c1-ab12.gif", "https://x.vn/a.png", "/brand/a.svg"]) expect(coverThumb(u, 480)).toBe(u);
  });
});

describe("coverImg", () => {
  it("có srcSet khi thu nhỏ được, chỉ có src khi không", () => {
    expect(coverImg("/api/course-covers/c1-ab12.jpg", "128px")).toEqual({
      src: "/api/course-covers/c1-ab12.jpg?w=480",
      srcSet: "/api/course-covers/c1-ab12.jpg?w=480 480w, /api/course-covers/c1-ab12.jpg?w=960 960w",
      sizes: "128px",
    });
    expect(coverImg("/brand/a.svg", "128px")).toEqual({ src: "/brand/a.svg" });
  });
});
