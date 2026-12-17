import { describe, expect, it } from "vitest";
import { bookLinkTarget } from "./bookLinks";
import { CARD_CODES, cardRef, cardsOfBook, parseIdiomSection } from "./idiomCards";

// Rút gọn từ bài trên web (10/12/2026): một mục có phim, một mục chỉ có tranh.
const WITH_FILM = `<h3 id="muc-1-easier-said-than-done" style="x">1. easier said than done</h3><p data-ipa="1" lang="en-fonipa" style="x">/ˌiːziɚ ˌsed ðən ˈdʌn/</p><figure style="x"><video controls poster="/api/lesson-media/images/poster.jpg" data-watch-key="bai602a" data-picture="/api/lesson-media/images/ink.webp" src="/api/lesson-media/videos/film.mp4"><track kind="captions" src="/api/lesson-media/transcripts/film.vtt" srclang="en"></video></figure><p><audio controls src="/api/lesson-media/videos/say.mp4">Your browser cannot play this audio.</audio></p><p style="x"><strong>easier said than done</strong> — simple to suggest but hard to actually carry out.</p><p><strong>Register:</strong> <em>informal</em></p><p><strong>Examples</strong></p><ul style="x"><li style="x">Losing weight is easier said than done.</li><li>Getting the team to agree was easier said than done.</li><li>Cooking a feast in ten minutes is easier said than done.</li></ul><aside><div>💡 Practice tip</div><div>Imagine it.</div></aside><aside data-nguon-goc="1"><ul><li>không phải ví dụ</li></ul></aside>`;
const PICTURE_ONLY = `<h3 id="muc-2-don-t-cry" style="x">2. don&#x27;t cry over spilled milk</h3><p data-ipa="1">/doʊnt kraɪ/</p><figure><img src="/api/lesson-media/images/milk.webp" alt="Illustration"></figure><p><audio controls src="/api/lesson-media/videos/milk.mp4"></audio></p><p><strong>don&#x27;t cry over spilled milk</strong> — don&#39;t be upset about what &amp; cannot change.</p><p><strong>Examples</strong></p><ul><li>It&#x27;s broken; <em>don&#x27;t cry over spilled milk</em>.</li></ul>`;
const HTML = `<p>mở bài</p>${WITH_FILM}${PICTURE_ONLY}<h3 id="muc-3-khac">3. khac</h3>`;

describe("đọc một mục thành ngữ trong bài để làm thẻ", () => {
  it("lấy tên, phiên âm, nghĩa, đúng 3 ví dụ, tranh mực, phim và tiếng đọc", () => {
    expect(parseIdiomSection(HTML, "muc-1-easier-said-than-done")).toEqual({
      name: "easier said than done",
      ipa: "/ˌiːziɚ ˌsed ðən ˈdʌn/",
      meaning: "simple to suggest but hard to actually carry out",
      examples: [
        "Losing weight is easier said than done.",
        "Getting the team to agree was easier said than done.",
        "Cooking a feast in ten minutes is easier said than done.",
      ],
      picture: "/api/lesson-media/images/ink.webp",
      audio: "/api/lesson-media/videos/say.mp4",
      film: { src: "/api/lesson-media/videos/film.mp4", poster: "/api/lesson-media/images/poster.jpg", captions: "/api/lesson-media/transcripts/film.vtt" },
    });
  });

  it("mục chỉ có tranh: không có phim; giải mã ký tự HTML; không lấn sang mục sau", () => {
    const card = parseIdiomSection(HTML, "muc-2-don-t-cry")!;
    expect(card.name).toBe("don't cry over spilled milk");
    expect(card.meaning).toBe("don't be upset about what & cannot change");
    expect(card.examples).toEqual(["It's broken; don't cry over spilled milk."]);
    expect(card.picture).toBe("/api/lesson-media/images/milk.webp");
    expect(card.film).toBeNull();
  });

  it("mục chưa có tranh (đang vẽ) vẫn ra thẻ, để mã QR in trên thẻ không dẫn tới trang lỗi", () => {
    const card = parseIdiomSection(`<h3 id="muc-4-new">4. new one</h3><p><audio src="/say.mp4"></audio></p><p><strong>new one</strong> — a meaning.</p>`, "muc-4-new")!;
    expect(card.name).toBe("new one");
    expect(card.picture).toBe("");
  });

  it("không thấy mục thì trả null", () => {
    expect(parseIdiomSection(HTML, "muc-9-khong-co")).toBeNull();
  });
});

describe("mã thẻ của Book 1", () => {
  it("có 30 thẻ, đánh số liền từ 1 theo thứ tự bài rồi thứ tự cụm", () => {
    expect(cardsOfBook(1)).toHaveLength(30);
    expect(cardRef("601e")).toEqual({ code: "601e", book: 1, number: 5, lessonId: "a351768c-9840-45a0-ad89-1bee461da80b", anchor: "muc-5-a-piece-of-cake" });
    expect(cardRef("605f")).toMatchObject({ number: 30, anchor: "muc-6-lose-one-s-temper" });
    expect(cardRef("toString")).toBeNull();
  });

  it("mã QR in trên thẻ (ec…) dẫn tới trang công khai, còn mã in trong sách (ei…) giữ nguyên đích cũ", () => {
    expect(bookLinkTarget("ec601e")).toBe("/cards/english-idioms/601e");
    for (const code of CARD_CODES) expect(bookLinkTarget(`ec${code}`)).toBe(`/cards/english-idioms/${code}`);
    expect(bookLinkTarget("ei601e")).toContain("/learn/english-idioms/lessons/");
  });
});

describe("thẻ của Book 2 trở đi (18/12/2026: «flashcard Book 2–35»)", () => {
  it("mã `<600+Lesson><a–f>`, mỗi Book 30 thẻ đánh số 1–30 theo bài và thứ tự cụm", () => {
    expect(cardRef("606a")).toMatchObject({ code: "606a", book: 2, number: 1, anchor: "muc-1-foot-the-bill" });
    expect(cardRef("610f")).toMatchObject({ book: 2, number: 30 });
    expect(cardRef("611a")).toMatchObject({ book: 3, number: 1 });
    expect(cardsOfBook(2)).toHaveLength(30);
    expect(cardsOfBook(35)).toHaveLength(30);
    expect(cardsOfBook(2).map((c) => c.number)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it("thẻ Book 1 giữ nguyên mã và số thứ tự", () => {
    expect(cardRef("601a")).toMatchObject({ book: 1, number: 1 });
    expect(cardRef("605f")).toMatchObject({ book: 1, number: 30 });
    expect(cardsOfBook(1)).toHaveLength(30);
  });

  it("mã QR ec<mã> in trên thẻ dẫn tới trang thẻ, mọi thẻ đều có đích", () => {
    expect(bookLinkTarget("ec606a")).toBe("/cards/english-idioms/606a");
    for (const code of CARD_CODES) expect(bookLinkTarget(`ec${code}`), code).toBe(`/cards/english-idioms/${code}`);
    expect(CARD_CODES.length).toBeGreaterThan(30 * 34);
  });

  it("mã không có thẻ thì không có trang", () => {
    expect(cardRef("606g")).toBeNull();
    expect(cardRef("999a")).toBeNull();
  });
});
