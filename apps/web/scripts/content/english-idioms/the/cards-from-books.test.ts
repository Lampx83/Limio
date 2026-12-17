import { describe, expect, it } from "vitest";
import { printCards } from "./cards-from-books";

const section = (n: number, name: string, picture: string) =>
  `<h3 id="muc-${n}-${name.toLowerCase().replace(/ /g, "-")}">${n}. ${name}</h3><p data-ipa="1">/ipa ${n}/</p><figure><video poster="/p.jpg" data-picture="${picture}" src="/f.mp4"></video></figure>` +
  `<p><strong>${name}</strong> — meaning ${n}.</p><p><strong>Examples</strong></p><ul><li>One ${name}.</li><li>Two ${name}.</li><li>Three ${name}.</li><li>Four ${name}.</li></ul>`;

const book = (sections: string) => ({ lessons: [{ items: [{ payload: { html: "<p>intro</p>" } }] }, { items: [{ payload: { html: sections } }] }] });

describe("thẻ in của một Book", () => {
  const names = ["foot the bill", "out of shape", "cup of joe", "window shopping", "save for a rainy day", "go Dutch"];
  const html = names.map((n, i) => section(i + 1, n, `/api/lesson-media/images/${i}.webp`)).join("");

  it("Lesson 6 là thẻ 1–6 của Book 2: mã 606a–606f, tối đa 3 ví dụ, tranh lấy từ mục", () => {
    const { cards, missing } = printCards(book(html), 2);
    expect(cards.filter((c) => c.code.startsWith("606")).map((c) => [c.code, c.number, c.name])).toEqual([
      ["606a", 1, "foot the bill"], ["606b", 2, "out of shape"], ["606c", 3, "cup of joe"], ["606d", 4, "window shopping"], ["606e", 5, "save for a rainy day"], ["606f", 6, "go Dutch"],
    ]);
    expect(cards[0]).toMatchObject({ book: 2, ipa: "/ipa 1/", meaning: "meaning 1", picture: "/api/lesson-media/images/0.webp" });
    expect(cards[0]!.examples).toEqual(["One foot the bill.", "Two foot the bill.", "Three foot the bill."]);
    expect(missing).toContain("607a");                            // mục của Lesson 7 không có trong bản xuất mẫu: phải báo, không lặng lẽ bỏ
  });

  it("mục chưa có tranh thì không ra thẻ và được báo thiếu", () => {
    const { cards, missing } = printCards(book(section(1, "foot the bill", "").replace(/<figure>.*?<\/figure>/, "")), 2);
    expect(cards.find((c) => c.code === "606a")).toBeUndefined();
    expect(missing).toContain("606a");
  });
});
