/**
 * Mã QR của thẻ flashcard (kiểu «Rosie ở giữa», như trong sách): tsx qr-cards.ts <the.json> <mặt Rosie .jpg vuông> <thư mục ra>
 * Chạy từ apps/web.
 */
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { artQr } from "../book/qr-art";

async function main() {
  const [cardsFile, faceFile, out] = process.argv.slice(2) as [string, string, string];
  const face = "data:image/jpeg;base64," + readFileSync(faceFile).toString("base64");
  mkdirSync(out, { recursive: true });
  const cards = JSON.parse(readFileSync(cardsFile, "utf8")) as { code: string }[];
  for (const { code } of cards) {
    const svg = artQr(`https://limio.vn/q/ec${code}`, "seal", face).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" ');
    await sharp(Buffer.from(svg)).png().toFile(`${out}/ec${code}.png`);
  }
  console.log(cards.length, "mã QR");
}

main();
