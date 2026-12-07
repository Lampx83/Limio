/**
 * Khối «Làm quen với nhà Rosie» ở bài mở đầu khoá English Idioms: 12 nhân vật thật sự xuất hiện trong phim Book 1
 * (thầy nhắc 07/12/2026: dàn có thêm 2 trẻ em và 1 con vật mà trang còn 8 người, trong đó cô Harper không có phim nào).
 * Hàm thuần, dùng cho cả bài trên máy chủ (cap-nhat-nha-rosie.ts) lẫn tệp nguồn sách (book/source/*.json).
 */
export const CAST_WORD = "Twelve";

/** Thứ tự trang sách: mỗi trang 4 người (Rosie · Arthur · Claire · Ben / Leo · Pike · Oscar · Alfie / June · Joe · Biscuit · Marmalade). */
export const CAST = [
  { key: "rosie", name: "Rosie", age: "Age 7", about: "A little girl who tends to take everything literally." },
  { key: "arthur", name: "Grandpa Arthur", age: "Age 72", about: "Rosie's grandfather, who loves telling old stories." },
  { key: "claire", name: "Claire", age: "Age 38", about: "Rosie's mom, a team leader at work." },
  { key: "ben", name: "Ben", age: "Age 40", about: "Rosie's dad, who runs a bakery café." },
  { key: "leo", name: "Leo", age: "Age 23", about: "Rosie's uncle, new in his first office job." },
  { key: "pike", name: "Mr. Pike", age: "Age 52", about: "A show-off neighbor with a sly streak." },
  { key: "oscar", name: "Oscar", age: "Age 9", about: "The curious boy next door, always up to a new trick." },
  { key: "alfie", name: "Alfie", age: "Age 4", about: "Rosie's little brother, who copies everything." },
  { key: "june", name: "Grandma June", age: "Age 69", about: "Rosie's grandmother, a gardener full of old sayings." },
  { key: "joe", name: "Farmer Joe", age: "Age 61", about: "A farmer who knows weather, animals and hard work." },
  { key: "biscuit", name: "Biscuit", age: "Grandpa's dog", about: "Small, scruffy and mad about treats." },
  { key: "marmalade", name: "Marmalade", age: "Claire's cat", about: "A proud ginger cat who rules the sofa." },
] as const;
export type CastKey = (typeof CAST)[number]["key"];

const FIGURE = /<figure style="[^"]*">.*?<\/figure>/gs;
const ALT = /alt="([^"]*)"/;
const KEY_OF = new Map<string, CastKey>(CAST.map((p) => [p.name, p.key]));

const card = (p: (typeof CAST)[number], src: string) =>
  `<figure style="margin:0;border:1px solid rgba(127,127,127,0.28);border-radius:.7rem;overflow:hidden"><img src="${src}" alt="${p.name}" loading="lazy" style="display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;margin:0;border-radius:0"><figcaption style="margin:0;padding:.6rem .75rem .75rem;line-height:1.5"><strong style="display:block;font-size:1.2rem">${p.name}</strong><span style="display:block;font-size:.95rem;color:rgba(127,127,127,0.95)">${p.age}</span><span style="display:block;font-size:1.05rem;margin-top:.3rem">${p.about}</span></figcaption></figure>`;

/**
 * Viết lại khối nhân vật trong html thân bài. Ảnh của người đã có giữ nguyên đường dẫn; người mới lấy từ `newSrc`.
 * Chạy lại được (bài đã 12 người thì giữ nguyên). Thiếu khối hay thiếu ảnh thì dừng, không đoán.
 */
export function rewriteCast(html: string, newSrc: (key: CastKey) => string): string {
  if (!html.includes("data-nha-rosie")) throw new Error("không thấy khối nhân vật (data-nha-rosie)");
  const open = html.indexOf(">", html.indexOf("data-nha-rosie")) + 1;
  const figures = [...html.slice(open).matchAll(FIGURE)];
  const have = new Map<string, string>();
  for (const [fig] of figures) {
    const name = ALT.exec(fig)?.[1] ?? "";
    const src = /src="([^"]+)"/.exec(fig)?.[1];
    if (src) have.set(KEY_OF.get(name) ?? name, src);
  }
  const last = figures.at(-1);
  if (!last) throw new Error("khối nhân vật không có thẻ figure nào");
  const from = open + figures[0]!.index!;
  const to = open + last.index! + last[0].length;
  const cards = CAST.map((p) => {
    const src = have.get(p.key) ?? newSrc(p.key);
    if (!src) throw new Error(`thiếu ảnh của ${p.name}`);
    return card(p, src);
  }).join("");
  return (html.slice(0, from) + cards + html.slice(to)).replace(/(Eight|Twelve) faces you meet in the films:/, `${CAST_WORD} faces you meet in the films:`);
}
