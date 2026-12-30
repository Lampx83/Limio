import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gradeDictation, gradeField, hasKeyword } from "./grade";

describe("dictation", () => {
  it.each([
    ["how can i help you", "How can I help you?"],
    ["  What’s   your nationality ", "What's your nationality?"],
    ["what is your job", "What's your job?"],
    ["What's your job", "What is your job?"],
    ["How do you spell O'Brien", "How do you spell O’Brien?"],
    ["how do you spell obrien", "How do you spell O’Brien?"],
    ["Can you spell Al Mansour, please", "Can you spell Al-Mansour, please?"],
    ["Can you spell almansour please", "Can you spell Al-Mansour, please?"],
  ])("%s ✓", (given, key) => expect(gradeDictation(given, key)).toBe(true));
  it.each([["", "What's your job?"], ["?", "What's your job?"], ["What your job", "What's your job?"], ["How old you are", "How old are you?"]])("%s ✗", (given, key) => expect(gradeDictation(given, key)).toBe(false));
});

describe("ô form", () => {
  it("số điện thoại bỏ qua khoảng trắng, gạch nối, dấu chấm", () => {
    for (const g of ["0915678234", "0915 678 234", "0915-678-234", "0915.678.234"]) expect(gradeField(g, { answers: ["0915 678 234"] })).toBe(true);
    expect(gradeField("0915 678 243", { answers: ["0915 678 234"] })).toBe(false);
  });
  it("chép cả phần in sẵn vẫn đúng", () => {
    expect(gradeField("Alessandro Ricci", { before: "Alessandro", answers: ["Ricci"] })).toBe(true);
    expect(gradeField("chris.obrien21@email.com", { after: ".obrien21@email.com", answers: ["chris"] })).toBe(true);
    expect(gradeField("ahmed.", { after: ".almansour24@gmail.com", answers: ["ahmed"] })).toBe(true);
    expect(gradeField("45 Oxford", { before: "45", after: "Road, Manchester", answers: ["Oxford"] })).toBe(true);
  });
  it("email giữ @ và dấu chấm", () => {
    const row = { before: "alessandro.", answers: ["ricci88@gmail.com"] };
    expect(gradeField("Ricci88@gmail.com", row)).toBe(true);
    expect(gradeField("alessandro.ricci88@gmail.com", row)).toBe(true);
    expect(gradeField("ricci88gmail.com", row)).toBe(false);
  });
  it("mạo từ và dấu trong tên không quan trọng; để trống là sai", () => {
    expect(gradeField("a nurse", { answers: ["nurse"] })).toBe(true);
    expect(gradeField("O’Brien", { answers: ["O'Brien"] })).toBe(true);
    expect(gradeField("Al Mansour", { answers: ["Al-Mansour"] })).toBe(true);
    expect(gradeField("  ", { answers: ["nurse"] })).toBe(false);
    expect(gradeField("Alessandro", { before: "Alessandro", answers: ["Ricci"] })).toBe(false);
  });
});

/** Các cách sinh viên hay viết ngày, giờ, giá; chạy trên đúng tệp học liệu để đáp án soạn thiếu cách viết là thấy ngay. */
describe("học liệu Bài 2–4: cách viết thường gặp", () => {
  const row = (lesson: string, d: number, id: string) => {
    const spec = JSON.parse(readFileSync(new URL(`../../../../../docs/hoc-lieu/a2-listening-practice/bai-${lesson}.json`, import.meta.url), "utf8"));
    return spec.content.dialogues[d - 1].form.find((r: { id: string }) => r.id === id);
  };
  it.each([
    ["02", 1, "address", "24 camden road, London"], ["02", 1, "email", "oliver.bennett26@gmail.com"], ["02", 2, "room", "305"], ["02", 3, "fee", "$18"], ["02", 5, "email", "niletech.com"], ["02", 4, "phone", "34612345678"],
    ["03", 1, "date", "12th October"], ["03", 1, "date", "Monday the 12th of October"], ["03", 1, "date", "12/10"], ["03", 1, "time", "9.30"], ["03", 1, "time", "half past nine"], ["03", 2, "price", "28.50 pounds"], ["03", 2, "price", "£28.50"],
    ["03", 2, "price", "28 pounds 50"], ["03", 5, "time", "3 pm"], ["03", 5, "price", "299"], ["03", 6, "course", "Wednesday 11 June"], ["03", 6, "course", "the 11th of June"], ["03", 6, "start", "6"], ["03", 4, "people", "two"],
    ["04", 1, "price", "12.75"], ["04", 1, "sending", "3 April"], ["04", 2, "coffee", "3.4"], ["04", 2, "order", "yes"], ["04", 3, "address", "42 Baker street"], ["04", 4, "time", "quarter to seven"], ["04", 4, "date", "August 22nd"], ["04", 6, "name", "Amira Hassan"],
  ] as const)("Bài %s hội thoại %i, %s: %s ✓", (l, d, id, given) => expect(gradeField(given, row(l, d, id))).toBe(true));
  it.each([["03", 1, "date", "13th October"], ["03", 1, "date", "Monday"], ["03", 1, "date", "October"], ["03", 1, "time", "9:13"], ["03", 2, "price", "28"], ["03", 2, "price", "28.15"], ["04", 2, "coffee", "3"], ["04", 4, "each", "16"], ["04", 6, "name", "Hassan"]] as const)(
    "Bài %s hội thoại %i, %s: %s ✗", (l, d, id, given) => expect(gradeField(given, row(l, d, id))).toBe(false));
  it("câu chép: OK và okay như nhau, 9.30 và 9:30 như nhau", () => {
    expect(gradeDictation("is 9.30 ok", "Is 9:30 okay?")).toBe(true);
    expect(gradeDictation("Is that OK for you?", "Is that okay for you?")).toBe(true);
    expect(gradeDictation("Is nine thirty OK?", "Is nine thirty okay?")).toBe(true);
  });
});

describe("ô trả lời bằng ý", () => {
  const rest = { answers: ["friendly and easy-going"], keywords: [["friendly", "easy going", "laugh*"]] };
  const both = { answers: ["a small black bag with a red strap"], keywords: [["black"], ["red", "strap"]] };
  const list = { answers: ["a phone, keys and a wallet"], keywords: [["phone"], ["key*"], ["wallet"]], need: 2 };
  it.each([["He's very Friendly!", rest], ["easygoing... easy-going", rest], ["he makes people laugh", rest], ["black, red strap", both], ["keys and phone", list], ["không friendly", rest]] as const)("%s ✓", (g, row) => expect(gradeField(g, row as never)).toBe(true));
  it.each([["", rest], ["not friendly", rest], ["unfriendly", rest], ["black", both], ["phone", list]] as const)("%s không tự khớp", (g, row) => expect(gradeField(g, row as never)).toBe(false));
  it("so theo từng từ, bỏ dấu tiếng Việt", () => {
    expect(hasKeyword("her mother", "he")).toBe(false);
    expect(hasKeyword("Bánh Chưng", "banh chung")).toBe(true);
    expect(hasKeyword("at Tết", "tet")).toBe(true);
    expect(hasKeyword("my grandparents’ house", "grandparent*")).toBe(true);
  });
  it("giờ có giới từ đứng trước vẫn đúng", () => {
    expect(gradeField("at about 6:45", { kind: "datetime", answers: ["6:45 am", "6:45"] })).toBe(true);
    expect(gradeField("at about 6:45", { kind: "number", answers: ["6:45"] })).toBe(false);
  });
});

describe("học liệu Bài 5–10: ô trả lời bằng ý và cách viết thường gặp", () => {
  const load = (lesson: number) => JSON.parse(readFileSync(new URL(`../../../../../docs/hoc-lieu/a2-listening-practice/bai-${String(lesson).padStart(2, "0")}.json`, import.meta.url), "utf8"));
  const row = (lesson: number, d: number, id: string) => load(lesson).content.dialogues[d - 1].form.find((r: { id: string }) => r.id === id);
  it.each([5, 6, 7, 8, 9, 10])("Bài %i: đáp án hiển thị của mọi ô được chấm đúng", (n) => {
    for (const d of load(n).content.dialogues) for (const r of d.form) expect(gradeField(r.answers[0], r), `${d.id}/${r.id}`).toBe(true);
  });
  it.each([
    [5, 1, "people", "5"], [5, 1, "brother", "David - 25 years old"], [5, 1, "bjob", "he teaches English"], [5, 2, "known", "10 years"], [5, 3, "eat", "banh chung"], [5, 3, "when", "Tết"], [5, 3, "stay", "3-4 days"], [5, 4, "like", "easygoing"], [5, 5, "why", "want freedom"], [5, 5, "think", "They are worried"], [5, 6, "when", "last Tet"],
    [6, 1, "often", "once a month"], [6, 2, "often", "1-2 times a week"], [6, 3, "often", "2 or 3 times a year"], [6, 5, "feel", "relaxed"], [6, 6, "why", "they understand each other"],
    [7, 1, "detail", "black, red strap"], [7, 3, "keys", "under the sofa"], [7, 4, "price", "£12"], [7, 4, "others", "red and black"], [7, 5, "under", "wallet and keys"], [7, 6, "feel", "worried"],
    [8, 3, "price", "420.000"], [8, 3, "price", "420,000 VND"], [8, 3, "size", "medium"], [8, 4, "watch", "under the bed"], [8, 5, "case", "pen, pencil, ruler"], [8, 6, "extra", "a red key ring"],
    [9, 1, "up", "6.15"], [9, 1, "breakfast", "about 6:45"], [9, 1, "work", "8"], [9, 1, "bed", "half past ten"], [9, 2, "shower", "before breakfast"], [9, 3, "often", "two times a week"], [9, 4, "homework", "7:30 - 8:30"], [9, 5, "feel", "He does not like it"],
    [10, 1, "up", "at 6:20 am"], [10, 2, "help", "take out the rubbish"], [10, 3, "ready", "had a shower"], [10, 3, "arrive", "8:05"], [10, 5, "long", "2 hours"], [10, 6, "breakfast", "always"],
  ] as const)("Bài %i hội thoại %i, %s: %s ✓", (l, d, id, given) => expect(gradeField(given, row(l, d, id))).toBe(true));
  it.each([
    [5, 1, "brother", "David"], [5, 1, "brother", "David, 35"], [5, 1, "live", "London"], [5, 4, "like", "He isn't friendly"], [5, 6, "left", "her grandfather"], [5, 6, "middle", "her grandmother"],
    [6, 1, "often", "every week"], [7, 3, "keys", "behind the sofa"], [7, 4, "price", "£20"], [8, 3, "price", "240,000"], [8, 4, "watch", "on the bed"], [8, 5, "case", "a pen"],
    [9, 1, "up", "6:50"], [9, 1, "breakfast", "7:45"], [9, 3, "often", "once a week"], [10, 3, "up", "6:15"], [10, 3, "arrive", "8:50"], [10, 5, "long", "3 hours"],
  ] as const)("Bài %i hội thoại %i, %s: %s không tự tính đúng", (l, d, id, given) => expect(gradeField(given, row(l, d, id))).toBe(false));
});
