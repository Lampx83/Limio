/**
 * Thẻ flashcard của Book 2–36 từ bản xuất sách (book<N>.json, cùng nguồn dựng sách lật), cho máy dựng thẻ trên 232 (cards_books.py).
 * Chạy từ apps/web:
 *   tsx scripts/content/english-idioms/the/cards-from-books.ts <thư mục book<N>.json> <thư mục ra> <mặt Rosie .jpg vuông> <Book…>
 * Ra: <ra>/the-b<N>.json (mỗi thẻ: code, book, number, name, ipa, meaning, examples, picture = đường dẫn tranh trên web)
 *     <ra>/qr/ec<mã>.png (mã QR «Rosie ở giữa» trỏ limio.vn/q/ec<mã>)
 * Mã và số thứ tự lấy từ lib/idiomCards.ts (cùng nguồn với trang thẻ và mã QR trên web), chữ lấy bằng chính parseIdiomSection của trang thẻ.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cardsOfBook, parseIdiomSection } from "../../../../src/lib/idiomCards";

type BookJson = { lessons: { items?: { payload?: { html?: string } }[] }[] };
export type PrintCard = { code: string; book: number; number: number; name: string; ipa: string; meaning: string; examples: string[]; picture: string };

/** Thẻ của Book `book`; cụm nào không đọc được thì báo trong `missing` (mã thẻ) chứ không bỏ lặng lẽ. */
export function printCards(source: BookJson, book: number): { cards: PrintCard[]; missing: string[] } {
  const html = source.lessons.flatMap((l) => (l.items ?? []).map((i) => i.payload?.html ?? "")).join("");
  const cards: PrintCard[] = [];
  const missing: string[] = [];
  for (const ref of cardsOfBook(book)) {
    const card = parseIdiomSection(html, ref.anchor);
    if (!card || !card.picture) {
      missing.push(ref.code);
      continue;
    }
    const { name, ipa, meaning, examples, picture } = card;
    cards.push({ code: ref.code, book, number: ref.number, name, ipa, meaning, examples: examples.slice(0, 3), picture });
  }
  return { cards, missing };
}

async function main() {
  const [dir, out, face, ...books] = process.argv.slice(2) as [string, string, string, ...string[]];
  const { default: sharp } = await import("sharp");
  const { artQr } = await import("../book/qr-art");
  const faceUri = "data:image/jpeg;base64," + readFileSync(face).toString("base64");
  mkdirSync(`${out}/qr`, { recursive: true });
  for (const b of books.map(Number)) {
    const { cards, missing } = printCards(JSON.parse(readFileSync(`${dir}/book${b}.json`, "utf8")), b);
    writeFileSync(`${out}/the-b${b}.json`, JSON.stringify(cards, null, 1));
    for (const { code } of cards) {
      const svg = artQr(`https://limio.vn/q/ec${code}`, "seal", faceUri).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" ');
      await sharp(Buffer.from(svg)).png().toFile(`${out}/qr/ec${code}.png`);
    }
    console.log(`Book ${b}: ${cards.length} thẻ${missing.length ? `; THIẾU ${missing.join(",")}` : ""}`);
  }
}

if (process.argv[1]?.endsWith("cards-from-books.ts")) void main();
