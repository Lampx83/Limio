import { describe, expect, it } from "vitest";
import { arCards, targetPictures } from "./cards";

const HTML = [
  "<h2>Six idioms</h2>",
  '<h3>1. practice makes perfect</h3><figure><img src="/api/lesson-media/images/a.webp" alt="practice makes perfect"></figure><p><strong>practice makes perfect</strong> — x.</p>',
  '<h3>2. don&#39;t judge a book by its cover</h3><figure><img alt="Illustration: don&#x27;t judge a book by its cover" src="/api/lesson-media/images/b.webp"></figure>',
  '<h3>3. couch potato</h3><figure><img src="/api/lesson-media/images/c.webp" alt="couch potato"></figure>',
  '<figure><video controls poster="/api/lesson-media/images/p.jpg" data-watch-key="bai001d" data-picture="/api/lesson-media/images/d.webp" src="/api/lesson-media/videos/f.mp4"><track kind="captions" src="/api/lesson-media/files/f.vtt" srclang="en"></video></figure>',
  '<h3>Quick review</h3><img src="https://elsewhere.example/x.png" alt="not ours">',
].join("");
const VOCAB = [
  { id: "1", term: "practice makes perfect", meaning: "you get good by doing it again and again", example: "Keep going. Practice makes perfect.", audioUrl: "/api/lesson-media/audio/a.mp3" },
  { id: "2", term: "don’t judge a book by its cover", meaning: "do not decide from looks" },
  { id: "3", term: "Couch Potato", meaning: "someone who watches too much TV" },
  { id: "4", term: "get a move on", meaning: "hurry" },
];

describe("thẻ AR của một bài", () => {
  const cards = arCards(HTML, VOCAB);
  const by = (t: string) => cards.find((c) => c.term.toLowerCase().includes(t))!;

  it("mỗi thành ngữ của danh sách từ có một thẻ với nghĩa, ví dụ, tiếng", () => {
    expect(cards.map((c) => c.term)).toEqual(VOCAB.map((v) => v.term));
    expect(by("practice")).toMatchObject({ itemId: "1", meaning: VOCAB[0]!.meaning, example: VOCAB[0]!.example, audioUrl: VOCAB[0]!.audioUrl });
  });

  it("mục có phim lấy đúng phim và phụ đề của mục đó; mục khác không có", () => {
    expect(by("couch").film).toEqual({ src: "/api/lesson-media/videos/f.mp4", captions: "/api/lesson-media/files/f.vtt" });
    expect(by("practice").film).toBeUndefined();
    expect(by("move").film).toBeUndefined();
  });

  it("dấu nháy viết kiểu nào cũng khớp", () => {
    expect(arCards(HTML.replace(/<h3>3\.[\s\S]*$/, '<h3>3. don&#39;t judge a book by its cover</h3><video src="/api/lesson-media/videos/g.mp4"></video>'), VOCAB)[1]!.film).toEqual({ src: "/api/lesson-media/videos/g.mp4" });
  });

  it("mục từ thiếu mã thì không thành thẻ", () => {
    expect(arCards("", [{ term: "x", meaning: "y" }])).toEqual([]);
  });

  it("phim ngoài kho bài học bị bỏ qua", () => {
    const evil = '<h3>1. get a move on</h3><video src="https://elsewhere.example/v.mp4"></video>';
    expect(arCards(evil, VOCAB)[3]!.film).toBeUndefined();
  });
});

describe("tranh cần nhận diện", () => {
  it("theo thứ tự danh sách từ: tranh có tên thành ngữ, thêm tranh gốc của phim; bỏ ảnh ngoài kho và mục không có tranh", () => {
    expect(targetPictures(HTML, VOCAB)).toEqual([
      { term: "practice makes perfect", src: "/api/lesson-media/images/a.webp" },
      { term: "don’t judge a book by its cover", src: "/api/lesson-media/images/b.webp" },
      { term: "Couch Potato", src: "/api/lesson-media/images/c.webp" },
      { term: "Couch Potato", src: "/api/lesson-media/images/d.webp" },
    ]);
  });
});
