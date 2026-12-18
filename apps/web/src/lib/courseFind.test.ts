import { describe, expect, it } from "vitest";
import { canSearch, cardsOf, findHeadings, groupByLetter, headingIndex, readRecent, rememberRecent, RECENT_MAX } from "./courseFind";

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

describe("tra theo nghĩa, ví dụ và tên bài", () => {
  const full = headingIndex([
    {
      id: "L1",
      title: "Lesson 1 · When Gossip Spreads",
      html: [h3("muc-1-spill-the-tea", "1. spill the tea") + h3("muc-2-over-the-moon", "2. over the moon")],
      cards: [
        { term: "spill the tea", meaning: "share gossip", example: "Come on, spill the tea.", audioUrl: "/a.mp4" },
        { term: "Over the moon", meaning: "extremely happy", example: "She was over the moon about the news." },
      ],
    },
    { id: "L2", title: "Lesson 2 · Happy Days", html: [], cards: [{ term: "on cloud nine", meaning: "very happy indeed" }] },
  ]);
  const found = (q: string) => findHeadings(full, q).map((e) => [e.text, e.matched]);

  it("mục có thẻ từ thì mang nghĩa, ví dụ, tiếng; thẻ không có tiêu đề vẫn tra được, dẫn tới đầu bài", () => {
    expect(full[0]).toMatchObject({ meaning: "share gossip", example: "Come on, spill the tea.", audioUrl: "/a.mp4" });
    expect(full[1]!.meaning).toBe("extremely happy");
    expect(full[2]).toEqual({ text: "on cloud nine", lessonId: "L2", lessonTitle: "Lesson 2 · Happy Days", anchor: "", meaning: "very happy indeed" });
    expect(full).toHaveLength(3);
  });

  it("tên thành ngữ đứng trước, rồi tới nghĩa, ví dụ, tên bài; nói rõ khớp ở đâu", () => {
    expect(found("happy")).toEqual([["over the moon", "meaning"], ["on cloud nine", "meaning"]]);
    expect(found("news")).toEqual([["over the moon", "example"]]);
    expect(found("gossip")).toEqual([["spill the tea", "meaning"], ["over the moon", "lesson"]]);
    expect(found("moon")).toEqual([["over the moon", "name"]]);
  });
});

describe("groupByLetter", () => {
  it("xếp theo chữ cái đầu không kể mạo từ", () => {
    const list = headingIndex([{ id: "a", title: "A", html: [h3("m1", "1. the big cheese") + h3("m2", "2. apple of one's eye") + h3("m3", "3. a bad apple") + h3("m4", "4. 5 o'clock shadow")] }]);
    expect(groupByLetter(list).map((g) => [g.letter, g.entries.map((e) => e.text)])).toEqual([
      ["#", ["5 o'clock shadow"]],
      ["A", ["apple of one's eye"]],
      ["B", ["a bad apple", "the big cheese"]],
    ]);
  });
});

describe("tra từ tiếng Trung", () => {
  const zh = headingIndex([
    {
      id: "B1",
      title: "Bài 1 · Công việc",
      html: [],
      cards: [
        { term: "文件", reading: "wénjiàn", meaning: "tài liệu, văn bản", example: "这份文件很重要。", exampleReading: "Zhè fèn wénjiàn hěn zhòngyào.", exampleMeaning: "Tài liệu này rất quan trọng.", note: "Lượng từ là 份.", audioUrl: "/w.mp3", exampleAudioUrl: "/e.mp3" },
        { term: "件", reading: "jiàn", meaning: "lượng từ cho sự việc" },
        { term: "绿色", reading: "lǜsè", meaning: "màu xanh lá" },
        { term: "问", reading: "wèn", meaning: "hỏi" },
      ],
    },
  ]);
  const found = (q: string) => findHeadings(zh, q).map((e) => [e.text, e.matched]);

  it("thẻ mang đủ phiên âm, dịch ví dụ, ghi chú và tiếng câu ví dụ", () => {
    expect(zh[0]).toMatchObject({ reading: "wénjiàn", exampleReading: "Zhè fèn wénjiàn hěn zhòngyào.", exampleMeaning: "Tài liệu này rất quan trọng.", note: "Lượng từ là 份.", exampleAudioUrl: "/e.mp3" });
  });

  it("gõ chữ Hán, một chữ cũng được; chữ trùng hẳn đứng trước", () => {
    expect(found("件")).toEqual([["件", "name"], ["文件", "name"]]);
    expect(found("重要")).toEqual([["文件", "example"]]);
  });

  it("gõ pinyin có dấu, không dấu, có hay không cách, số thanh, v thay ü", () => {
    for (const q of ["wénjiàn", "wenjian", "wen jian", "wen2jian4"]) expect(found(q)[0]).toEqual(["文件", "reading"]);
    expect(found("lvse")).toEqual([["绿色", "reading"]]);
    expect(found("wen")).toEqual([["问", "reading"], ["文件", "reading"]]);
    expect(found("jian")).toEqual([["件", "reading"], ["文件", "reading"]]);
  });

  it("pinyin trùng mạo từ tiếng Anh như «an» vẫn tra được", () => {
    expect(findHeadings(headingIndex([{ id: "a", title: "A", html: [], cards: [{ term: "安", reading: "ān", meaning: "yên" }] }]), "an").map((e) => e.text)).toEqual(["安"]);
  });

  it("gõ nghĩa tiếng Việt không dấu cũng ra", () => {
    expect(found("tai lieu")).toEqual([["文件", "meaning"]]);
  });

  it("một chữ Hán thì tìm được, một chữ cái thì chưa", () => {
    expect([canSearch("件"), canSearch(" w "), canSearch("we")]).toEqual([true, false, true]);
  });

  it("bảng A–Z xếp theo pinyin; mục chữ Hán thiếu phiên âm vào «#»", () => {
    expect(groupByLetter(zh).map((g) => [g.letter, g.entries.map((e) => e.text)])).toEqual([
      ["J", ["件"]],
      ["L", ["绿色"]],
      ["W", ["问", "文件"]],
    ]);
    expect(groupByLetter(headingIndex([{ id: "a", title: "A", html: [], cards: [{ term: "好", meaning: "tốt" }] }]))[0]!.letter).toBe("#");
  });
});

describe("cardsOf", () => {
  it("lấy đủ trường của dòng bảng từ, bỏ trường rỗng và dòng không có từ", () => {
    expect(cardsOf({ items: [{ id: "1", term: "件", reading: "jiàn", note: " ", trackStartSec: 3 }, { meaning: "x" }, null] })).toEqual([{ term: "件", reading: "jiàn" }]);
    expect(cardsOf(null)).toEqual([]);
  });
});

describe("kết quả mở gần đây", () => {
  const mk = (n: number) => ({ text: `word ${n}`, lessonId: `L${n}`, lessonTitle: `Lesson ${n}`, anchor: `a${n}` });

  it("kết quả mới mở đứng đầu; mở lại một mục thì nó nhảy lên đầu, không lặp", () => {
    let list = rememberRecent([], mk(1));
    list = rememberRecent(list, mk(2));
    list = rememberRecent(list, mk(1));
    expect(list.map((h) => h.text)).toEqual(["word 1", "word 2"]);
  });

  it("chỉ giữ 10 kết quả gần nhất", () => {
    let list: ReturnType<typeof mk>[] = [];
    for (let n = 1; n <= 12; n++) list = rememberRecent(list, mk(n));
    expect(RECENT_MAX).toBe(10);
    expect(list).toHaveLength(10);
    expect(list[0]?.text).toBe("word 12");
    expect(list[9]?.text).toBe("word 3");
  });

  it("chỉ giữ các trường của mục, bỏ trường lạ (matched…)", () => {
    const list = rememberRecent([], { ...mk(1), meaning: "m", matched: "name" } as never);
    expect(list[0]).toEqual({ ...mk(1), meaning: "m" });
  });

  it("đọc lại từ chuỗi đã lưu; hỏng hay sai dạng thì trả rỗng", () => {
    expect(readRecent(JSON.stringify([mk(1)]))).toEqual([mk(1)]);
    expect(readRecent("không phải json")).toEqual([]);
    expect(readRecent(JSON.stringify({ a: 1 }))).toEqual([]);
    expect(readRecent(JSON.stringify([{ text: "x" }, mk(2)]))).toEqual([mk(2)]);
    expect(readRecent(null)).toEqual([]);
  });
});
