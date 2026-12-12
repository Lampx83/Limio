import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILES, profileForCourse } from "./courseProfiles";
import { withBodyPictures } from "./itemCoverage";

describe("khoá nào cũng cùng một cấu trúc", () => {
  it("khoá thuộc giáo trình đã khai thì dùng giáo trình đó", () => {
    expect(profileForCourse(DEFAULT_PROFILES, { slug: "hsk-4-quyen-1", title: "HSK 4" }).key).toBe("hsk");
  });

  it("khoá chưa khai (kể cả khoá tạo sau này) tự là một giáo trình, mã là tên khoá", () => {
    const p = profileForCourse(DEFAULT_PROFILES, { slug: "toan-9", title: "Toán 9" });
    expect(p.key).toBe("toan-9");
    expect(p.title).toBe("Toán 9");
    expect(new RegExp(p.courses).test("toan-9")).toBe(true);
    expect(new RegExp(p.courses).test("toan-90")).toBe(false);
  });

  it("không giáo trình nào có trang xem riêng", () => {
    expect(DEFAULT_PROFILES.filter((p) => "browser" in p)).toEqual([]);
  });
});

describe("hình của từng mục lấy từ bài đọc", () => {
  const html = `<img src="/a.webp" alt="make an appearance" loading="lazy"><img alt="Illustration: spread like wildfire" src="/b.webp"><img src="/c.webp" alt="keep one&#39;s ears open">`;
  const words = [{ term: "Make an appearance" }, { term: "spread like wildfire" }, { term: "keep one's ears open" }, { term: "lend an ear" }, { term: "spill the tea", imageUrl: "/d.webp" }];

  it("gắn hình có chú thích trùng tên mục; hình đã khai thì giữ, không thấy thì để trống", () => {
    expect(withBodyPictures(words, [html]).map((w) => w.imageUrl)).toEqual(["/a.webp", "/b.webp", "/c.webp", undefined, "/d.webp"]);
  });

  it("tranh nằm trong video dưới tiêu đề của mục (không có thẻ ảnh) vẫn là hình của mục đó", () => {
    const body = `<h3 id="muc-1">1. couch potato</h3><p>x</p><figure><video data-picture="/ink1.webp" src="/f.mp4"></video></figure><video data-picture="/ink2.webp"></video><h3 id="muc-2">2. lend a hand</h3><p>chưa có tranh</p><h2>Ôn nhanh</h2><video data-picture="/khac.webp"></video>`;
    expect(withBodyPictures<{ term: string; imageUrl?: string }>([{ term: "couch potato" }, { term: "lend a hand" }], [body]).map((w) => w.imageUrl)).toEqual(["/ink1.webp", undefined]);
  });
});
