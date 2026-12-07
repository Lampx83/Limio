/**
 * Kiểm phần bài học trên web của từng thành ngữ English Idioms, để trang /admin/tien-do-hoc-lieu không chỉ có ảnh và clip
 * mà đủ mọi phần (thầy dặn 08/12/2026): chữ do LLM soạn, audio, tranh. Đọc thẳng nội dung bài trong DB nên luôn đúng lúc xem.
 *
 * Nguồn trong một bài: khối `vocab_list` (mỗi thành ngữ: term, meaning, example, situation, audioUrl) và khối `richtext`
 * mục «sáu thành ngữ», mỗi thành ngữ một `<h3>` «N. thành ngữ» kèm audio, tranh, lời giải thích. Hàm ở đây thuần, không gọi DB.
 */
import type { Cell } from "@/lib/contentProgress";

export type VocabEntry = { term?: string; meaning?: string; example?: string; situation?: string; audioUrl?: string };

/** Khoá so khớp tên thành ngữ giữa bảng 232 và bài web: chữ thường, nháy cong thành thẳng, gộp khoảng trắng. */
export const idiomKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const text = (html: string) =>
  html
    .replace(/<(audio|video|script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Tách richtext thành từng mục thành ngữ: «<h3 …>3. get the picture</h3> … » → khoá idiomKey("get the picture"). */
export function splitSections(html: string): Map<string, string> {
  const out = new Map<string, string>();
  const parts = html.split(/<h3\b/i).slice(1);
  for (const part of parts) {
    const head = part.slice(part.indexOf(">") + 1, part.search(/<\/h3>/i));
    const name = text(head).replace(/^\d+\.\s*/, "");
    if (name) out.set(idiomKey(name), part);
  }
  return out;
}

/** Dưới mức này, mục thành ngữ coi như chưa có lời giải thích (chỉ có tên và nút nghe). */
const MIN_SECTION_CHARS = 120;
const src = (html: string, tag: string) => html.match(new RegExp(`<${tag}\\b[^>]*\\bsrc="([^"]+)"`, "i"))?.[1];

export const IDIOM_COLUMNS = [
  { key: "chu", label: "Chữ (LLM)" },
  { key: "audio", label: "Audio" },
  { key: "tranh", label: "Ảnh trong bài" },
] as const;

/** Ba ô Chữ / Audio / Tranh của một thành ngữ; ô có tệp thì mang `href` để bấm xem/nghe. */
export function idiomCells(vocab: VocabEntry | undefined, section: string | undefined): Record<string, Cell> {
  if (!vocab && !section) {
    const none: Cell = { state: "todo", detail: "chưa có trong bài trên web" };
    return { chu: none, audio: none, tranh: none };
  }
  const parts: [string, boolean][] = [
    ["nghĩa", !!vocab?.meaning?.trim()],
    ["ví dụ", !!vocab?.example?.trim()],
    ["tình huống", !!vocab?.situation?.trim()],
    ["lời giải thích trong bài", !!section && text(section).length >= MIN_SECTION_CHARS],
  ];
  const have = parts.filter(([, ok]) => ok).length;
  const missing = parts.filter(([, ok]) => !ok).map(([n]) => n);
  const chu: Cell =
    have === parts.length
      ? { state: "done", detail: "đủ nghĩa, ví dụ, tình huống, lời giải thích" }
      : { state: have ? "partial" : "todo", detail: `thiếu ${missing.join(", ")}` };

  const sound = (section && src(section, "audio")) || vocab?.audioUrl?.trim() || undefined;
  const audio: Cell = sound ? { state: "done", detail: "bấm để nghe", href: sound } : { state: "todo", detail: "chưa có audio" };

  const picture = section && src(section, "img");
  const tranh: Cell = picture ? { state: "done", detail: "bấm để xem", href: picture } : { state: "todo", detail: "mục thành ngữ trong bài chưa có tranh" };
  return { chu, audio, tranh };
}
