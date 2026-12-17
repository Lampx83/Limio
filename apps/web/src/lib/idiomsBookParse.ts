/**
 * Đọc một thành ngữ từ HTML của bài học (khối richtext) để dựng trang công khai. Nền là `parseIdiomSection` (cùng bộ đọc với trang
 * thẻ flashcard), thêm những phần chỉ trang đầy đủ mới cần: loại cụm (Register), mẹo luyện, chuyện nguồn gốc («Behind the words»)
 * kèm nguồn tham khảo. Mọi chữ lấy ra là văn bản thuần (đã bỏ thẻ), không bao giờ là HTML, nên đưa thẳng vào React là an toàn.
 */
import { parseIdiomSection, type IdiomCard } from "./idiomCards";

export type IdiomOrigin = { title: string; paragraphs: string[]; sources: Array<{ name: string; url: string }> };
export type BookIdiom = IdiomCard & {
  anchor: string;
  /** «informal · verb phrase» */
  register: string | null;
  tip: string | null;
  origin: IdiomOrigin | null;
};

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
      if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? whole;
      return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Phần HTML của một mục: từ `<h3 id="anchor">` tới `<h3` kế tiếp. */
function sectionOf(html: string, anchor: string): string | null {
  const start = html.indexOf(`<h3 id="${anchor}"`);
  if (start < 0) return null;
  const next = html.indexOf("<h3 ", start + 4);
  return html.slice(start, next < 0 ? undefined : next);
}

const SAFE_URL = /^https?:\/\//i;

function parseOrigin(section: string): IdiomOrigin | null {
  const aside = /<aside\b[^>]*data-nguon-goc="chu"[^>]*>([\s\S]*?)<\/aside>/.exec(section)?.[1];
  if (!aside) return null;
  const title = text(/<div[^>]*>([\s\S]*?)<\/div>/.exec(aside)?.[1] ?? "").replace(/^\S+\s*Behind the words:\s*/i, "");
  const paragraphs: string[] = [];
  const sources: IdiomOrigin["sources"] = [];
  for (const m of aside.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const body = m[1]!;
    if (/^\s*Sources?:/i.test(text(body))) {
      for (const a of body.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const url = a[1]!.replace(/&amp;/g, "&");
        if (SAFE_URL.test(url)) sources.push({ name: text(a[2]!), url });
      }
    } else {
      const t = text(body);
      if (t) paragraphs.push(t);
    }
  }
  return paragraphs.length ? { title, paragraphs, sources } : null;
}

export function parseBookIdiom(html: string, anchor: string): BookIdiom | null {
  const card = parseIdiomSection(html, anchor);
  const section = sectionOf(html, anchor);
  if (!card || !section) return null;
  const register = text(/<p[^>]*><strong>Register:<\/strong>\s*([\s\S]*?)<\/p>/.exec(section)?.[1] ?? "") || null;
  const tipBody = /<aside\b[^>]*>\s*<div[^>]*>[^<]*Practice tip<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/.exec(section)?.[1];
  return { ...card, anchor, register, tip: tipBody ? text(tipBody) || null : null, origin: parseOrigin(section) };
}
