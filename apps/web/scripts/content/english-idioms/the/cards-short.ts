/**
 * Chữ của mọi thành ngữ từ Lesson 6 cho short loại ảnh: tsx cards-short.ts <the-bai-live.json> <the-bai.json>
 * the-bai-live.json: kết quả của bai.sql chạy trên CSDL server 224.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseIdiomSection } from "../../../../src/lib/idiomCards";

const items = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { lesson: number; html: string }[];
const out = items.flatMap(({ lesson, html }) =>
  [...html.matchAll(/<h3 id="(muc-[^"]+)"/g)].flatMap((m) => {
    const card = parseIdiomSection(html, m[1]!);
    if (!card) return [];
    const { name, ipa, meaning, examples, picture } = card;
    return [{ lesson, name, ipa, meaning, examples: examples.slice(0, 3), picture }];
  }),
);
writeFileSync(process.argv[3]!, JSON.stringify(out));
console.log(out.length, "thẻ | thiếu tranh:", out.filter((c) => !c.picture).length, "| thiếu ví dụ:", out.filter((c) => c.examples.length < 3).length);
