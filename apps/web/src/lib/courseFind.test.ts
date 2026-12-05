import { describe, expect, it } from "vitest";
import { findHeadings, headingIndex } from "./courseFind";

const h3 = (id: string, text: string) => `<h3 id="${id}" style="x">${text}</h3><p>body</p>`;
const index = headingIndex([
  { id: "L1", title: "Lesson 1 · Rumours", html: ["<nav>x</nav>" + h3("muc-1-spill-the-tea", "1. spill the tea") + h3("muc-2-lend-an-ear", "2. lend an ear")] },
  { id: "L40", title: "Lesson 40 · Favourites", html: [h3("muc-3-the-apple-of-one-s-eye", "3. the apple of one&#39;s eye"), '<h3 id="muc-4-tea">4. <em>not one&#8217;s</em> cup of tea</h3>', "<h3>no anchor here</h3>"] },
]);

describe("headingIndex", () => {
  it("lấy mọi mục có neo, bỏ số thứ tự và thẻ, giải mã thực thể", () => {
    expect(index.map((e) => e.text)).toEqual(["spill the tea", "lend an ear", "the apple of one's eye", "not one’s cup of tea"]);
    expect(index[2]).toEqual({ text: "the apple of one's eye", lessonId: "L40", lessonTitle: "Lesson 40 · Favourites", anchor: "muc-3-the-apple-of-one-s-eye" });
  });
});

describe("findHeadings", () => {
  const texts = (q: string, limit?: number) => findHeadings(index, q, limit).map((e) => e.text);

  it("nháy thẳng, nháy cong hay không nháy, thiếu «a», «the» đều ra", () => {
    for (const q of ["apple of ones eye", "the apple of one’s eye", "Apple of one's eye"]) expect(texts(q)).toEqual(["the apple of one's eye"]);
    expect(texts("lend ear")).toEqual(["lend an ear"]);
  });

  it("gõ dở từ cuối vẫn ra; mọi từ phải có mặt", () => {
    expect(texts("spil")).toEqual(["spill the tea"]);
    expect(texts("spill eye")).toEqual([]);
  });

  it("khớp trọn đứng trước, rồi khớp đầu câu, rồi khớp giữa câu; có giới hạn", () => {
    expect(texts("tea")).toEqual(["spill the tea", "not one’s cup of tea"]);
    expect(texts("tea", 1)).toEqual(["spill the tea"]);
    expect(findHeadings(headingIndex([{ id: "a", title: "A", html: [h3("m1", "1. cup of tea party") + h3("m2", "2. a cup of tea")] }]), "cup of tea")[0]!.anchor).toBe("m2");
  });

  it("ô trống, một chữ cái hay toàn mạo từ thì không trả gì", () => {
    for (const q of ["", "  ", "a", "the", "’"]) expect(texts(q)).toEqual([]);
  });
});
