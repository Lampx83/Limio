/** Chạy một lần: viết lại khối nhân vật trong tệp nguồn sách (book1.json, en.json) thành 12 người. Ảnh người mới là chỗ giữ chỗ, sách lấy ảnh từ assets/<tên>.jpg. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rewriteCast } from "./cast12";

for (const name of ["book1.json", "en.json"]) {
  const file = join(__dirname, "book/source", name);
  const data = JSON.parse(readFileSync(file, "utf8")) as { lessons: { items: { payload?: { html?: string } }[] }[] };
  let n = 0;
  for (const item of data.lessons.flatMap((l) => l.items)) {
    const html = item.payload?.html;
    if (html?.includes("data-nha-rosie")) { item.payload!.html = rewriteCast(html, (k) => `assets/${k}.jpg`); n++; }
  }
  writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
  console.log(name, n, "khối nhân vật");
}
