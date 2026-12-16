import { describe, expect, it } from "vitest";
import { missingMedia } from "./thieu";

const section = (n: number, extra: string) =>
  `<h3 id="muc-${n}-x" style="a">${n}. couch potato</h3>${extra}<p><strong>couch potato</strong> — someone who watches a lot of TV.</p>` +
  `<p><strong>Examples</strong></p><ul><li>Don&#39;t be a <b>couch potato</b>.</li><li>He is a couch potato.</li></ul>`;

describe("missingMedia", () => {
  it("báo thành ngữ thiếu tranh, thiếu tiếng; đủ cả hai thì bỏ qua", () => {
    const html = section(1, '<img src="a.webp"><audio src="a.mp4"></audio>') + section(2, '<audio src="b.mp4"></audio>') + section(3, '<img src="c.webp">');
    expect(missingMedia(html).map((m) => [m.n, m.picture, m.audio])).toEqual([[2, true, false], [3, false, true]]);
  });

  it("tranh nằm làm ảnh chờ của phim cũng tính là có tranh", () => {
    expect(missingMedia(section(1, '<video data-picture="a.webp"></video><audio></audio>'))).toEqual([]);
  });

  it("lấy tên, nghĩa, ví dụ sạch thẻ", () => {
    expect(missingMedia(section(4, ""))[0]).toMatchObject({
      n: 4, name: "couch potato", meaning: "someone who watches a lot of TV", examples: ["Don't be a couch potato.", "He is a couch potato."],
    });
  });

  it("mục không phải thành ngữ (không có ví dụ) thì không tính", () => {
    expect(missingMedia('<h3 id="muc-1-on-tap">1. Review</h3><p>x</p>')).toEqual([]);
  });
});
