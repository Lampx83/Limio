import { describe, expect, it } from "vitest";
import { applyMedia, fixSentences, newItems, SENTENCE_FIXES, type Card } from "./cards-plan";

const cards: Card[] = [
  { id: "a", term: "art", meaning: "mỹ thuật", reading: "/ɑːt/" },
  { id: "b", term: "compass", meaning: "com-pa" },
];

describe("newItems — khối thẻ mới", () => {
  it("gắn đúng tệp đã có cho từng thẻ, thẻ chưa có thì để trống", () => {
    const out = newItems(cards, { a: { imageUrl: "/i/a.webp", audioUrl: "/a/a.mp3" } });
    expect(out[0]).toEqual({ ...cards[0], imageUrl: "/i/a.webp", audioUrl: "/a/a.mp3" });
    expect(out[1]).toEqual(cards[1]);
  });
});

describe("applyMedia — khối đã có trên web", () => {
  const existing = [
    { id: "a", term: "art", meaning: "giảng viên đã sửa nghĩa", audioUrl: "/old.mp3" },
    { id: "z", term: "thêm tay", meaning: "thẻ giảng viên tự thêm" },
  ];

  it("chỉ thay trường media; chữ giảng viên sửa giữ nguyên, thẻ đã xoá không thêm lại", () => {
    const { items, changed } = applyMedia(existing, { a: { imageUrl: "/i/a.webp" }, b: { imageUrl: "/i/b.webp" } });
    expect(items).toEqual([{ ...existing[0], imageUrl: "/i/a.webp" }, existing[1]]);
    expect(changed).toBe(1);
  });

  it("chạy lại không có gì mới thì không đổi", () => {
    expect(applyMedia(existing, { a: { audioUrl: "/old.mp3" } }).changed).toBe(0);
  });
});

describe("fixSentences — sửa câu ví dụ sai trong bài chữ", () => {
  it("thay đúng câu và bản dịch, chạy lại không đổi nữa", () => {
    const html = "<li>We have art lesson on Monday. — <em>Chúng tôi có tiết học Mỹ thuật vào thứ Hai.</em></li>";
    const once = fixSentences(html, SENTENCE_FIXES);
    expect(once).toBe("<li>We have an art lesson on Monday. — <em>Chúng tôi có tiết Mỹ thuật vào thứ Hai.</em></li>");
    expect(fixSentences(once, SENTENCE_FIXES)).toBe(once);
  });
});
