/**
 * Chữ của bài học cho trợ giảng AI. Trước 29/12/2026 trợ giảng chỉ đọc khối `markdown`, trong khi hầu hết bài soạn bằng `richtext`,
 * `vocab_list` và `dialogue`: lời dặn nói "bám nội dung bài" mà phần nội dung gần như rỗng, nên trợ giảng đoán mò hoặc từ chối.
 * File này là hàm thuần: đổi từng loại khối ra chữ, rồi chọn phần liên quan tới câu hỏi khi bài dài hơn giới hạn.
 */

/** Giới hạn chữ của bài gửi kèm mỗi lượt (khoảng 4–5 nghìn token tiếng Việt). */
export const LESSON_TEXT_MAX = 14_000;

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "–", mdash: "—", hellip: "…", times: "×", middot: "·", rarr: "→", larr: "←", laquo: "«", raquo: "»" };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
}

/** HTML của khối Văn bản → chữ có xuống dòng: tiêu đề thành "## …", mục danh sách "- …", ô bảng cách nhau " | ". */
export function htmlToText(html: string): string {
  const s = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|svg|math|iframe)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/<h[1-6]\b[^>]*>/gi, "\n## ")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/t[dh]>\s*(?=<t[dh]\b)/gi, " | ")
    .replace(/<br\s*\/?>|<\/?(?:p|div|section|article|aside|figure|figcaption|blockquote|ul|ol|table|thead|tbody|tr|details|summary|pre|hr)\b[^>]*>|<\/(?:h[1-6]|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return (
    decodeEntities(s)
      // Ký hiệu phiên âm của khoá tiếng Trung: {{租 ^zū}} → 租 (zū).
      .replace(/\{\{\s*([^{}^]*?)\s*\^\s*([^{}]*?)\s*\}\}/g, (_, a: string, b: string) => (b ? `${a} (${b})` : a))
      .split("\n")
      .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
      .filter((l) => l && l !== "-" && l !== "##")
      .join("\n")
  );
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(rec) : []);

function label(kind: string, ...parts: string[]): string {
  const t = parts.filter(Boolean).join(". ");
  return t ? `[${kind}: ${t}]` : `[${kind}]`;
}

/**
 * Chữ của MỘT khối nội dung; rỗng nếu khối không có gì cho người học đọc. `teacher_note` luôn rỗng: ghi chú của giảng viên có thể
 * chứa đáp án và không bao giờ được tới tay học viên, kể cả qua lời trợ giảng.
 */
export function contentItemText(type: string, payload: unknown): string {
  const p = rec(payload);
  switch (type) {
    case "richtext":
      return htmlToText(str(p.html));
    case "markdown":
      return str(p.body);
    case "vocab_list": {
      const rows = list(p.items)
        .filter((i) => str(i.term))
        .map((i) => {
          const head = `${str(i.term)}${str(i.reading) ? ` (${str(i.reading)})` : ""}: ${str(i.meaning)}`;
          const example = str(i.example) ? `VD: ${str(i.example)}${str(i.exampleMeaning) ? ` (${str(i.exampleMeaning)})` : ""}` : "";
          return `- ${[head, htmlToText(str(i.note)), example].filter(Boolean).join(" — ")}`;
        });
      return rows.length ? [`## ${str(p.title) || "Vocabulary"}`, ...rows].join("\n") : "";
    }
    case "dialogue": {
      const rows = list(p.turns)
        .filter((t) => str(t.text))
        .map((t) => `${str(t.speaker) ? `${str(t.speaker)}: ` : ""}${str(t.text)}${str(t.translation) ? ` (${str(t.translation)})` : ""}`);
      return rows.length ? [`## ${str(p.title) || "Dialogue"}`, ...rows].join("\n") : "";
    }
    case "video":
    case "audio":
      return label(type === "video" ? "Video" : "Audio", str(p.title), str(p.caption));
    case "pdf":
    case "file":
      return label("File", str(p.title) || str(p.filename));
    case "external_link":
    case "embed":
      return label("Link", str(p.title));
    case "html_block":
    case "scorm":
      return label("Interactive", str(p.title));
    default:
      return "";
  }
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const STOP = new Set(
  "là và của có cho các một những này đó kia thì mà như được với trong ngoài khi nào gì sao thế vậy ạ em thầy cô bạn mình hãy giúp không phải ở ra vào để hay hoặc về từ bài nghĩa the a an of to in is are and or what how why do does this that it for on with me my i you can please".split(" "),
);

/** Từ khoá của câu hỏi: từ có nghĩa (bỏ từ hư) và mỗi cặp chữ Hán/Nhật/Hàn liền nhau. */
function keywords(q: string): string[] {
  const out = new Set<string>();
  for (const w of q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (CJK_RE.test(w)) {
      if (w.length === 1) out.add(w);
      for (let i = 0; i + 2 <= w.length; i++) out.add(w.slice(i, i + 2));
    } else if (w.length > 1 && !STOP.has(w)) out.add(w);
  }
  return [...out];
}

const CHUNK = 900;
const GAP = "[…]";

/** Chia chữ thành các khúc dưới ~900 ký tự, mỗi khúc nhớ tiêu đề mục chứa nó. */
function chunks(text: string): Array<{ heading: string; text: string }> {
  const out: Array<{ heading: string; text: string }> = [];
  let heading = "";
  let cur = "";
  const flush = () => {
    if (cur) out.push({ heading, text: cur });
    cur = "";
  };
  for (const raw of text.split("\n")) {
    if (/^#{1,6}\s/.test(raw)) {
      flush();
      heading = raw.replace(/^#+\s*/, "");
    }
    for (let line = raw; line; ) {
      const part = line.slice(0, CHUNK);
      line = line.slice(CHUNK);
      if (cur && cur.length + part.length + 1 > CHUNK) flush();
      cur = cur ? `${cur}\n${part}` : part;
    }
  }
  flush();
  return out;
}

/**
 * Chọn chữ của bài trong giới hạn `max`: bài ngắn giữ nguyên; bài dài giữ khúc mở đầu và các khúc trùng từ khoá với câu hỏi, đúng
 * thứ tự trong bài, chỗ bỏ đánh dấu "[…]", kèm tên các mục bị bỏ để trợ giảng vẫn biết bài có những gì.
 */
export function pickLessonText(text: string, question: string, max: number = LESSON_TEXT_MAX): string {
  if (text.length <= max) return text;
  const cs = chunks(text);
  const keys = keywords(question);
  const hits = keys.map((k) => cs.filter((c) => c.text.toLowerCase().includes(k)).length);
  const score = cs.map((c) => {
    const t = c.text.toLowerCase();
    const h = c.heading.toLowerCase();
    // Từ hiếm trong bài nặng hơn từ xuất hiện khắp nơi; trùng ở tiêu đề mục tính thêm một nửa.
    return keys.reduce((s, k, i) => s + ((t.includes(k) ? 1 : 0) + (h.includes(k) ? 0.5 : 0)) * Math.log(1 + cs.length / Math.max(1, hits[i]!)), 0);
  });
  const budget = max - Math.min(900, Math.floor(max / 5));
  const keep = new Set<number>();
  let used = 0;
  const take = (i: number) => {
    const cost = cs[i]!.text.length + GAP.length + 2;
    if (keep.has(i) || used + cost > budget) return;
    keep.add(i);
    used += cost;
  };
  take(0);
  const order = cs.map((_, i) => i).sort((a, b) => score[b]! - score[a]! || a - b);
  for (const i of order) take(i);

  const lines: string[] = [];
  cs.forEach((c, i) => {
    if (keep.has(i)) lines.push(c.text);
    else if (lines.at(-1) !== GAP) lines.push(GAP);
  });
  const kept = new Set([...keep].map((i) => cs[i]!.heading));
  const dropped = [...new Set(cs.map((c) => c.heading))].filter((h) => h && !kept.has(h));
  const body = lines.join("\n");
  if (!dropped.length) return body.slice(0, max);
  return `${body}\n(Sections of this lesson not shown here: ${dropped.join("; ")})`.slice(0, max);
}
