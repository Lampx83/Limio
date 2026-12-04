import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readBook } from "./content";

const source = JSON.parse(readFileSync(join(__dirname, "source/en.json"), "utf8"));
const book = readBook(source);

describe("đọc nội dung khoá để dàn trang sách", () => {
  it("bài 1 có bốn thành ngữ theo đúng thứ tự, đủ nghĩa, ví dụ, mẹo và nguồn gốc", () => {
    expect(book.lesson.idioms.map((i) => i.name)).toEqual(["smart cookie", "the apple of one's eye", "big cheese", "couch potato"]);
    const first = book.lesson.idioms[0]!;
    expect(first.definition).toBe("a clever, quick-witted person.");
    expect(first.register).toBe("informal · noun");
    expect(first.examples).toHaveLength(2);
    expect(first.tip.label).toBe("Practice tip");
    expect(first.tip.html).toContain("light bulb");
    expect(first.origin.title).toBe("Origin: no one knows why");
    expect(first.origin.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(first.origin.paragraphs.join(" ")).not.toContain("Sources:");
    expect(first.origin.sources).toEqual([{ label: "Wordnik, citing the OED", url: "https://blog.wordnik.com/happy-national-cookie-day-sink-your-teeth-into-six-cookie-idioms" }]);
    for (const idiom of book.lesson.idioms) {
      expect(idiom.examples.length).toBeGreaterThan(0);
      expect(idiom.origin.sources.length).toBeGreaterThan(0);
    }
  });

  it("bài đoán trước giữ thứ tự xáo của các nghĩa và biết nghĩa nào đúng", () => {
    expect(book.lesson.guess.choices.map((c) => c.idiom)).toEqual([1, 3, 0, 2]);
    expect(book.lesson.guess.choices[2]!.meaning).toBe("a clever, quick-thinking person");
  });

  it("đáp án quiz lấy từ phần giải thích, câu tranh trỏ đúng thành ngữ", () => {
    expect(book.quiz.situations).toHaveLength(4);
    expect(book.quiz.situations[0]!.answer).toBe(0);
    expect(book.quiz.situations[0]!.text).toMatch(/^Everyone assumed/);
    expect(book.quiz.pictures.map((p) => p.answer)).toEqual([2, 3, 0, 1]);
    expect(book.quiz.fills.map((f) => [f.stem, f.answer])).toEqual([
      ["a smart ____", "cookie"],
      ["the apple of one's ____", "eye"],
      ["a big ____", "cheese"],
      ["couch ____", "potato"],
    ]);
  });

  it("bài mở đầu có tám gương mặt và các bảng", () => {
    expect(book.intro.people.map((p) => p.name)).toEqual(["Rosie", "Grandpa Arthur", "Claire", "Ben", "Leo", "Ms. Harper", "Mr. Pike", "Biscuit"]);
    expect(book.intro.people[0]).toMatchObject({ age: "Age 7", about: "A little girl who tends to take everything literally." });
    expect(book.intro.examples.rows).toHaveLength(3);
    expect(book.intro.study.steps).toHaveLength(6);
    expect(book.intro.road.rows).toHaveLength(3);
    expect(book.intro.using.items).toHaveLength(4);
  });

  it("không còn chỗ giữ chỗ hay đường dẫn video của web", () => {
    expect(JSON.stringify(book)).not.toMatch(/\{\{|\/api\/lesson-media/);
  });

  it("thiếu một phần thì báo lỗi chứ không in sách thiếu trang", () => {
    const broken = JSON.parse(JSON.stringify(source));
    const item = broken.lessons[1].items.find((i: { id: string }) => i.id.startsWith("c9eee9ca"));
    item.payload.html = item.payload.html.replace(/data-nguon-goc="1"/g, "");
    expect(() => readBook(broken)).toThrow(/smart cookie/);
  });
});
