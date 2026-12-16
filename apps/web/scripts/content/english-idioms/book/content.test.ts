import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readBook } from "./content";

const source = JSON.parse(readFileSync(join(__dirname, "source/en.json"), "utf8"));
const book = readBook(source);
const NAMES = ["make an appearance", "spread like wildfire", "keep one's ears open", "lend an ear", "beat around the bush", "spill the tea"];

describe("đọc nội dung khoá để dàn trang sách (Bài 1 của đề cương 6 thành ngữ)", () => {
  it("bài 1 có sáu thành ngữ theo đúng thứ tự, đủ nghĩa, sắc thái, ví dụ và mẹo", () => {
    expect(book.number).toBe(1);
    expect(book.topic).toBe("When Gossip Spreads Fast");
    expect(book.lesson.idioms.map((i) => i.name)).toEqual(NAMES);
    const first = book.lesson.idioms[0]!;
    expect(first.definition).toBe("to show up or be present at an event.");
    expect(first.register).toBe("neutral · verb phrase");
    expect(first.examples).toHaveLength(2);
    expect(first.tip.label).toBe("Practice Tip");
    expect(first.tip.html).toContain("show up");
    for (const idiom of book.lesson.idioms) expect(idiom.examples.length).toBeGreaterThan(0);
  });

  it("hộp nguồn gốc có thì đủ chuyện và đường dẫn, không có thì thành ngữ đó không có trang chuyện", () => {
    const told = book.lesson.idioms.filter((i) => i.origin);
    expect(told.length).toBeGreaterThanOrEqual(3);
    for (const { origin } of told) {
      expect(origin!.title).not.toMatch(/^(Origin|Did you know|Behind the words)/i);   // tiền tố của nhãn web bị bỏ
      expect(origin!.title).toMatch(/^\p{L}/u);
      expect(["history", "words"]).toContain(origin!.kind);
      expect(origin!.paragraphs.join(" ")).not.toContain("Sources:");
      expect(origin!.sources.length).toBeGreaterThanOrEqual(1);
      expect(origin!.sources.length).toBeLessThanOrEqual(2);
    }
    const bare = JSON.parse(JSON.stringify(source));
    for (const item of bare.lessons[1].items) item.payload.html = item.payload.html.replace(/<aside data-nguon-goc="[^"]*"[\s\S]*?<\/aside>/g, "");
    expect(readBook(bare).lesson.idioms.map((i) => i.origin)).toEqual([null, null, null, null, null, null]);
  });

  it("hộp nguồn gốc có tranh (figure trong aside) thì đọc được địa chỉ tranh và tranh không lẫn vào chữ của chuyện", () => {
    const withPicture = JSON.parse(JSON.stringify(source));
    for (const item of withPicture.lessons[1].items) {
      if (typeof item.payload.html === "string")
        item.payload.html = item.payload.html.replace(/(<aside data-nguon-goc="[^"]*"[^>]*>\s*<div[^>]*>[\s\S]*?<\/div>)/, '$1<figure data-nguon-tranh="1"><img src="/api/lesson-media/images/u1-17-abc.webp" alt="x"></figure>');
    }
    const drawn = readBook(withPicture).lesson.idioms.filter((i) => i.origin);
    expect(drawn.length).toBeGreaterThanOrEqual(3);
    expect(drawn.some((i) => i.origin!.image === "/api/lesson-media/images/u1-17-abc.webp")).toBe(true);
    for (const i of drawn) expect(i.origin!.paragraphs.join(" ")).not.toContain("<img");
    expect(book.lesson.idioms.filter((i) => i.origin).every((i) => i.origin!.image === null)).toBe(true);
  });

  it("mục tiêu, đoán trước, bảng ôn và phần nói viết lấy từ bài", () => {
    expect(book.lesson.objectives.items.length).toBeGreaterThanOrEqual(4);
    expect(book.lesson.guess.choices.map((c) => c.idiom)).toEqual([3, 1, 0, 4, 2, 5]);
    expect(book.lesson.guess.after).toContain("guessing wrong");
    expect(book.lesson.review.head).toEqual(["Idiom", "Meaning"]);
    expect(book.lesson.review.rows.map((r) => r[0])).toEqual(NAMES);
    expect(book.lesson.sayIt.challenge.html).toContain("gossip");
    expect(book.lesson.sayIt.sample).toContain("spread like wildfire");
    expect(book.lesson.summary).toHaveLength(2);
  });

  it("quiz: tình huống, câu đúng sai, điền từ — đáp án lấy từ lựa chọn đúng", () => {
    expect(book.quiz.situations.map((s) => s.answer)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(book.quiz.situations[0]!.text).toBe("A celebrity arrives at a charity event and waves to the crowd.");
    for (const s of book.quiz.situations) expect(s.text).not.toMatch(/^Situation|Which idiom|^["“']|["”']$/);
    expect(book.quiz.judgements.map((j) => [j.idiom, j.correct])).toEqual([[0, true], [1, false], [2, false], [3, false], [4, false], [5, true]]);
    expect(book.quiz.judgements[0]!.text).toBe("The missing student made an appearance in the classroom just before the bell.");
    expect(book.quiz.judgements[4]!.text).toBe("He beat around the bush and answered the question directly.");
    expect(book.quiz.fills.map((f) => f.answer)).toEqual(["appearance", "wildfire", "one's", "ear", "bush", "tea"]);
    expect(book.quiz.fills[2]!.stem).toBe("keep ____ ears open");
    expect(book.quiz.fills[2]!.accept).toContain("your");
    expect(book.quiz.count).toBe(19);
  });

  it("bài mở đầu có mười hai gương mặt và các bảng", () => {
    expect(book.intro.people.map((p) => p.name)).toEqual(["Rosie", "Grandpa Arthur", "Claire", "Ben", "Leo", "Mr. Pike", "Oscar", "Alfie", "Grandma June", "Farmer Joe", "Biscuit", "Marmalade"]);
    expect(book.intro.people[0]).toMatchObject({ age: "Age 7" });
    expect(book.intro.examples.rows).toHaveLength(3);
    expect(book.intro.study.steps).toHaveLength(6);
    expect(book.intro.road.rows).toHaveLength(3);
    expect(book.intro.using.items).toHaveLength(4);
  });

  it("không còn chỗ giữ chỗ hay đường dẫn tệp của web", () => {
    expect(JSON.stringify(book)).not.toMatch(/\{\{|\/api\/lesson-media/);
  });

  it("thiếu một phần thì báo lỗi chứ không in sách thiếu trang", () => {
    const broken = JSON.parse(JSON.stringify(source));
    const item = broken.lessons[1].items.find((i: { payload: { html: string } }) => i.payload.html.includes('id="muc-1-'));
    item.payload.html = item.payload.html.replace("<strong>make an appearance</strong> — ", "");
    expect(() => readBook(broken)).toThrow(/make an appearance/);
  });
});
