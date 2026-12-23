/**
 * Hàm thuần: thêm hộp «Did you know?» / «Behind the words» và dòng «Read more» (Wiktionary) vào cuối mục của từng thành ngữ
 * trong khối nội dung bài English Idioms. Khuôn hộp y hệt Book 1 (xem book/source/book1.json); chạy lại thì thay hộp và dòng cũ của chính nó,
 * không động tới thứ khác trong mục (kể cả hộp làm tay và dòng AR).
 * Hộp đã có đường dẫn nguồn thì không thêm «Read more» nữa: một mục chỉ cần một chỗ dẫn nguồn (thầy góp ý 23/12).
 */
export type Origin = { kind: "history" | "words"; title: string; paragraphs: string[]; sources: [string, string][]; image?: string };
export type More = { label: string; url: string };
export type Entry = { origin?: Origin; more?: More };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const decode = (s: string) => s.replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
export const norm = (s: string) => decode(s).replace(/<[^>]+>/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

const TEXT = 'style="font-size:1.25rem;line-height:1.8;margin:.35rem 0"';
const LINE = "margin:.5rem 0 0;font-size:.95rem";
const HEAD = {
  history: { flag: "1", icon: "📜", label: "Did you know?" },
  words: { flag: "chu", icon: "🔎", label: "Behind the words:" },
} as const;
const OLD_BOX = /<aside data-nguon-goc="[^"]*"[\s\S]*?<\/aside>/g;
const OLD_MORE = /<p data-parity="more"[\s\S]*?<\/p>/g;

const SOURCED_BOX = /<aside data-nguon-goc="[^"]*"(?:(?!<\/aside>)[\s\S])*?<a [^>]*href="https?:/;

/** Gỡ dòng «Read more» ở những mục mà hộp phía trên đã có đường dẫn nguồn; phần còn lại giữ nguyên từng chữ. */
export function dropRepeatedMore(html: string): { html: string; dropped: number } {
  let dropped = 0;
  const parts = html.split(/(?=<h3 id="muc-\d-)/).map((part) =>
    SOURCED_BOX.test(part) ? part.replace(OLD_MORE, () => (dropped++, "")) : part,
  );
  return { html: parts.join(""), dropped };
}

const PICTURE = "max-width:100%;max-height:50vh;width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);border-radius:.5rem;display:block;margin-inline:auto";
function pictureHtml(src: string, alt: string): string {
  return `<figure data-nguon-tranh="1" style="margin:.4rem 0 .7rem"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" style="${PICTURE}"></figure>`;
}

export function boxHtml(o: Origin): string {
  const h = HEAD[o.kind];
  return (
    `<aside data-nguon-goc="${h.flag}" style="border-left:4px solid rgba(180,120,40,.65);background:rgba(180,120,40,.08);border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0">` +
    `<div style="font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgb(180,120,40);margin:0 0 .3rem">${h.icon} ${h.label} ${esc(o.title)}</div>` +
    (o.image ? pictureHtml(o.image, o.title) : "") +
    o.paragraphs.map((p) => `<p ${TEXT}>${esc(p)}</p>`).join("") +
    `<p style="font-size:.95rem;margin:.5rem 0 0;color:rgba(127,127,127,0.95)">Sources: ` +
    o.sources.map(([name, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>`).join("; ") +
    `</p></aside>`
  );
}

export function moreHtml(m: More): string {
  return `<p data-parity="more" style="${LINE}">📖 <b>Read more:</b> <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.label)}</a></p>`;
}

/** `entries`: khoá là tên thành ngữ (chữ thường, dấu nháy thẳng). Trả về html mới và tên các thành ngữ đã chạm tới (đúng như viết trong bài). */
export function addBoxes(html: string, entries: Record<string, Entry>): { html: string; added: string[] } {
  const parts = html.split(/(?=<h3 id="muc-\d-)/);
  const added: string[] = [];
  for (let k = 0; k < parts.length; k++) {
    if (!/^<h3 id="muc-\d-/.test(parts[k]!)) continue;
    const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(parts[k]!)?.[1] ?? "";
    const name = norm(heading).replace(/^\d+\.\s*/, "");
    const entry = entries[name];
    if (!entry || (!entry.origin && !entry.more)) continue;
    let part = parts[k]!;
    part = part.replace(OLD_BOX, "");   // có dữ liệu mà không có hộp: hộp cũ (đã bị soát loại) cũng phải gỡ
    const more = entry.origin?.sources.length ? undefined : entry.more;
    if (more || entry.origin) part = part.replace(OLD_MORE, "");
    const at = part.indexOf("<h2");
    const block = (entry.origin ? boxHtml(entry.origin) : "") + (more ? moreHtml(more) : "");
    parts[k] = at < 0 ? part + block : part.slice(0, at) + block + part.slice(at);
    added.push(decode(heading.replace(/<[^>]+>/g, "")).replace(/^\s*\d+\.\s*/, "").trim());
  }
  return { html: parts.join(""), added };
}
