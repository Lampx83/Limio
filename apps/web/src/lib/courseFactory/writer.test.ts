import { describe, expect, it, vi } from "vitest";
import type { Ask, AskRequest } from "./ai";
import { SOURCE_LIMIT } from "./outline";
import { checkPicture, digestSource, writeOutline, writeQuestions, writeReading, writeTerms } from "./writer";

/** LLM giả: mỗi loại lời gọi (theo `name`) trả lần lượt các câu đã định. */
function fakeAsk(answers: Record<string, unknown[]>) {
  const calls: AskRequest[] = [];
  const ask = vi.fn(async (r: AskRequest) => {
    calls.push(r);
    const next = answers[r.name]?.shift();
    if (next === undefined) throw new Error(`không định trước lời gọi ${r.name}`);
    return typeof next === "function" ? next(r) : next;
  }) as unknown as Ask;
  return { ask, calls, count: (name: string) => calls.filter((c) => c.name === name).length };
}

const reading = (word: string) => ({
  intro: `Mở đầu ${word}`,
  sections: ["Một", "Hai", "Ba"].map((heading) => ({ heading, body: `${word} `.repeat(300) })),
  summary: ["ý"],
});
const input = { course: "Xác suất", brief: "Sinh viên năm 2", outline: "Chương 1: Phép thử", lesson: "Phép thử", chapter: "Chương 1", source: "tài liệu gốc" };

const ok = { example: "có", problems: [] as unknown[] };
const flaw = (kind: string, quote: string, verdict = "lỗi") => {
  const problem = { kind, quote, check: "tính lại", verdict, fix: "phải là 0,5" };
  return { example: "có", problems: [problem, problem] };
};

describe("writeReading", () => {
  it("soát không thấy lỗi thì giữ bản đầu, không viết lại", async () => {
    const { ask, count } = fakeAsk({ lesson_reading: [reading("nháp")], reading_review: [ok] });
    const out = await writeReading(ask, input);
    expect(out.reading.intro).toBe("Mở đầu nháp");
    expect(count("lesson_reading")).toBe(1);
  });

  it("soát thấy lỗi thì viết lại, đưa cả bản nháp, lời chê và tài liệu", async () => {
    const { ask, calls } = fakeAsk({ lesson_reading: [reading("nháp"), reading("sửa")], reading_review: [flaw("tính sai", "Mở đầu  NHÁP"), ok] });
    const out = await writeReading(ask, input);
    expect(out).toMatchObject({ reading: { intro: "Mở đầu sửa" }, problems: ["Chỗ «Mở đầu  NHÁP» (tính sai): phải là 0,5"] });
    expect(calls.map((c) => c.name)).toEqual(["lesson_reading", "reading_review", "lesson_reading", "reading_review"]);
    for (const part of ["phải là 0,5", "Mở đầu nháp", "tài liệu gốc"]) expect(calls[2]!.user).toContain(part);
  });

  it("bài cụt thì bắt viết lại dù người soát không chê; bản sửa vẫn cụt hơn thì giữ bản đủ", async () => {
    const thin = { intro: "a", sections: [{ heading: "Một", body: "ngắn" }], summary: [] };
    const first = fakeAsk({ lesson_reading: [thin, reading("đủ")], reading_review: [ok, ok] });
    expect((await writeReading(first.ask, input)).reading.sections).toHaveLength(3);
    const second = fakeAsk({ lesson_reading: [reading("đủ"), thin], reading_review: [flaw("tính sai", "Mở đầu đủ")] });
    expect((await writeReading(second.ask, input)).reading.sections).toHaveLength(3);
  });

  it("bỏ lời chê không chỉ được vào chữ có trong bài; khoá không có tài liệu thì không xét «bịa»", async () => {
    const wrongQuote = fakeAsk({ lesson_reading: [reading("nháp")], reading_review: [flaw("tính sai", "câu không hề có")] });
    expect((await writeReading(wrongQuote.ask, input)).problems).toEqual([]);
    const takenBack = fakeAsk({ lesson_reading: [reading("nháp")], reading_review: [flaw("tính sai", "Mở đầu nháp", "không lỗi")] });
    expect((await writeReading(takenBack.ask, input)).problems).toEqual([]);
    const noSource = fakeAsk({ lesson_reading: [reading("nháp")], reading_review: [flaw("bịa", "Mở đầu nháp")] });
    expect((await writeReading(noSource.ask, { ...input, source: undefined })).problems).toEqual([]);
  });

  it("bài không có ví dụ cụ thể thì bắt thêm", async () => {
    const { ask, calls } = fakeAsk({ lesson_reading: [reading("nháp"), reading("sửa")], reading_review: [{ ...ok, example: "không" }, ok] });
    await writeReading(ask, input);
    expect(calls[2]!.user).toContain("Chưa có ví dụ cụ thể");
  });

  it("giảng viên góp ý thì lần viết đầu đã theo góp ý", async () => {
    const { ask, calls } = fakeAsk({ lesson_reading: [reading("mới")], reading_review: [ok] });
    await writeReading(ask, { ...input, previous: "bài cũ", note: "thêm ví dụ bóng bàn" });
    expect(calls[0]!.user).toContain("bài cũ");
    expect(calls[0]!.user).toContain("thêm ví dụ bóng bàn");
  });
});

const question = (prompt: string) => ({
  type: "mcq",
  prompt,
  explanation: "vì thế",
  options: [{ label: "đúng", isCorrect: true }, { label: "sai 1", isCorrect: false }, { label: "sai 2", isCorrect: false }, { label: "sai 3", isCorrect: false }],
});
/** Người làm bài giỏi: chọn đúng lựa chọn «đúng», trừ câu ở `wrong`. */
const solver = (wrong: number[] = [], unclear: number[] = []) => (r: AskRequest) => ({
  answers: String(r.user)
    .split(/^Câu \d+\. /m)
    .slice(1)
    .map((block, i) => {
      const right = Number(/(\d)\) đúng/.exec(block)![1]);
      return { question: i + 1, correct: [wrong.includes(i + 1) ? (right % 4) + 1 : right], doubt: unclear.includes(i + 1) ? "hiểu được hai cách" : "" };
    }),
});

describe("writeQuestions", () => {
  it("bỏ câu làm lại ra đáp án khác và câu mơ hồ, rồi viết bù cho đủ 5", async () => {
    const { ask, calls } = fakeAsk({
      lesson_quiz: [{ questions: ["a", "b", "c", "d", "e"].map(question) }, { questions: ["a", "f", "g", "h"].map(question) }],
      quiz_check: [solver([2], [4]), solver()],
    });
    const { questions, dropped } = await writeQuestions(ask, { lesson: "x", body: "bài" });
    expect(questions.map((q) => q.prompt)).toEqual(["a", "c", "e", "f", "g"]);
    expect(dropped).toBe(2);
    // Người soát không được thấy đáp án.
    expect(String(calls[1]!.user)).not.toMatch(/isCorrect|vì thế/);
  });

  it("còn quá ít câu dùng được thì báo lỗi để máy làm lại", async () => {
    const { ask } = fakeAsk({ lesson_quiz: [{ questions: [question("a")] }, { questions: [] }], quiz_check: [solver()] });
    await expect(writeQuestions(ask, { lesson: "x", body: "bài" })).rejects.toThrow("1 câu hỏi");
  });
});

describe("writeTerms", () => {
  it("bỏ thuật ngữ không có trong bài và thẻ trùng", async () => {
    const card = (term: string) => ({ term, meaning: "nghĩa", example: "ví dụ" });
    const { ask } = fakeAsk({ lesson_terms: [{ terms: [card("Phép thử"), card("phép thử"), card("Phương sai")] }] });
    expect((await writeTerms(ask, { lesson: "x", body: "Tung đồng xu là một **phép thử**." })).map((t) => t.term)).toEqual(["Phép thử"]);
  });
});

describe("writeOutline", () => {
  const outline = (n: number, target: number) => ({ target, chapters: [{ title: "Chương", lessons: Array.from({ length: n }, (_, i) => `Bài ${i}`) }] });
  const input = { title: "Khoá", brief: "20 bài" };

  it("số bài khớp yêu cầu thì dùng luôn", async () => {
    const { ask, count } = fakeAsk({ course_outline: [outline(20, 20)] });
    expect((await writeOutline(ask, input)).chapters[0]!.lessons).toHaveLength(20);
    expect(count("course_outline")).toBe(1);
  });

  it("dài quá yêu cầu thì bắt gộp lại; gộp hỏng thì giữ bản đầu", async () => {
    const { ask, calls } = fakeAsk({ course_outline: [outline(35, 20), outline(20, 20)] });
    expect((await writeOutline(ask, input)).chapters[0]!.lessons).toHaveLength(20);
    expect(calls[1]!.user).toContain("đúng 20 bài");
    expect(calls[1]!.schema).toMatchObject({ properties: { chapters: { maxItems: 5, items: { properties: { lessons: { maxItems: 4 } } } } } });
    const bad = fakeAsk({ course_outline: [outline(35, 20), { target: 20, chapters: [] }] });
    expect((await writeOutline(bad.ask, input)).chapters[0]!.lessons).toHaveLength(35);
  });
});

describe("digestSource", () => {
  const long = "Một câu trong giáo trình dài.\n\n".repeat(SOURCE_LIMIT / 12);
  it("tài liệu dài: đọc hết mọi khúc, ghép theo thứ tự", async () => {
    let n = 0;
    const ask = (async (r: AskRequest) => ({ topics: [/Khúc (\d+)/.exec(String(r.user))![1], `${n++}`] })) as unknown as Ask;
    const digest = await digestSource(ask, long);
    expect(digest.match(/^Phần \d+/gm)).toEqual(["Phần 1", "Phần 2", "Phần 3"]);
  });
  it("một khúc lỗi thì báo lỗi, không âm thầm bỏ khúc đó", async () => {
    const ask = (async (r: AskRequest) => {
      if (String(r.user).startsWith("Khúc 2")) throw new Error("LLM bận");
      return { topics: ["a"] };
    }) as unknown as Ask;
    await expect(digestSource(ask, long)).rejects.toThrow("LLM bận");
  });
});

describe("checkPicture", () => {
  const fine = { seen: "một người", writing: "", body: "ổn", scene: "ổn", why: "" };
  const jpeg = Buffer.from("x");

  it("tranh ổn thì nhìn một lần là đủ, có gửi kèm ảnh", async () => {
    const { ask, calls } = fakeAsk({ picture_check: [fine] });
    expect(await checkPicture(ask, jpeg, "Người tung đồng xu")).toBe("");
    expect(JSON.stringify(calls[0]!.user)).toContain("data:image/jpeg;base64,");
  });

  it("chỉ coi là lỗi khi hai lần nhìn đều thấy lỗi", async () => {
    const text = { ...fine, writing: "SALE" };
    expect(await checkPicture(fakeAsk({ picture_check: [text, text] }).ask, jpeg, "x")).toContain("SALE");
    expect(await checkPicture(fakeAsk({ picture_check: [{ ...fine, body: "hỏng", why: "tay thừa" }, fine] }).ask, jpeg, "x")).toBe("");
    expect(await checkPicture(fakeAsk({ picture_check: [text, { ...fine, scene: "khác hẳn", why: "vẽ con mèo" }] }).ask, jpeg, "x")).toBe("vẽ con mèo");
  });
});
