/**
 * Đọc nội dung 30 thẻ từ bản xuất bài học: tsx cards-data.ts <b1-live.json> <the.json>
 * b1-live.json: kết quả của b1.sql chạy trên CSDL server 224.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { cardsOfBook, parseIdiomSection } from "../../../../src/lib/idiomCards";
const items = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { lesson: string; type: string; payload: { html?: string } }[];
const out = cardsOfBook(1).map((ref) => {
  const html = items.filter((i) => i.lesson === ref.lessonId && i.type === "richtext").map((i) => i.payload.html ?? "").join("");
  const card = parseIdiomSection(html, ref.anchor);
  if (!card) throw new Error(`không đọc được ${ref.code} ${ref.anchor}`);
  return { ...ref, ...card };
});
writeFileSync(process.argv[3]!, JSON.stringify(out, null, 1));
console.log(out.length, "thẻ | số ví dụ:", [...new Set(out.map((c) => c.examples.length))].join(","), "| có phim:", out.filter((c) => c.film).length, "| có tiếng:", out.filter((c) => c.audio).length, "| thiếu phiên âm:", out.filter((c) => !c.ipa).length);
