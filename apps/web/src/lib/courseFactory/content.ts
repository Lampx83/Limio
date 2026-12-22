/** Nội dung máy soạn cho một bài: dạng bài đọc, tranh đầu bài, lời đọc, câu hỏi. Hàm thuần. */

export type Reading = { intro: string; sections: { heading: string; body: string }[]; summary: string[] };

const SUMMARY_HEADING = "Tóm tắt";
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function cleanReading(raw: unknown): Reading {
  const r = (raw ?? {}) as { intro?: unknown; sections?: unknown; summary?: unknown };
  const sections = (Array.isArray(r.sections) ? r.sections : [])
    .map((s: { heading?: unknown; body?: unknown }) => ({
      heading: text(s?.heading).replace(/^#+\s*/, "").slice(0, 200),
      // `##` đánh dấu mục của bài (lời đọc bám theo), nên tiêu đề nằm trong thân mục phải thấp hơn.
      body: text(s?.body).replace(/^#{1,2}\s+/gm, "### "),
    }))
    .filter((s) => s.heading && s.body);
  return { intro: text(r.intro), sections, summary: (Array.isArray(r.summary) ? r.summary : []).map(text).filter(Boolean) };
}

export function readingMarkdown(r: Reading): string {
  return [
    r.intro,
    ...r.sections.map((s) => `## ${s.heading}\n\n${s.body}`),
    r.summary.length ? `## ${SUMMARY_HEADING}\n\n${r.summary.map((x) => `- ${x}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const LEADING_PICTURE = /^!\[[^\]]*\]\([^)]*\)\s*/;

export function leadingPicture(markdown: string): { url: string; alt: string } | null {
  const m = /^!\[([^\]]*)\]\(([^)]*)\)/.exec(markdown);
  return m ? { alt: m[1]!, url: m[2]! } : null;
}

export function withPicture(markdown: string, url: string, alt: string): string {
  return `![${alt.replace(/[[\]\n]/g, "").slice(0, 150)}](${url})\n\n${markdown.replace(LEADING_PICTURE, "")}`;
}

/** Bỏ ký hiệu markdown để máy đọc không đọc cả dấu sao, dấu gạch. */
function spoken(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split("\n")
    .map((line) => line.replace(/^\s*(#{1,6}|[-*+]|\d+\.|>)\s+/, "").replace(/\|/g, " ").trim())
    .filter((line) => line && !/^[-:\s]+$/.test(line))
    .map((line) => (/[.!?:;,]$/.test(line) ? line : `${line}.`))
    .join(" ")
    .replace(/[*_`~$]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lời đọc của bài, mỗi mục `##` một đoạn mang đúng tiêu đề đó để trang bài tô sáng mục đang đọc. */
export function lectureScript(markdown: string): { anchor: string; text: string }[] {
  const [intro = "", ...rest] = markdown.replace(LEADING_PICTURE, "").split(/^## +/m);
  const parts = [{ anchor: "mo-dau", text: spoken(intro) }];
  for (const block of rest) {
    const [heading = "", ...body] = block.split("\n");
    const title = heading.trim();
    const isSummary = title === SUMMARY_HEADING;
    parts.push({ anchor: isSummary ? "tong-ket" : title, text: spoken(`${title}\n${body.join("\n")}`) });
  }
  const seen = new Map<string, number>();
  return parts
    .filter((p) => p.text)
    .map((p) => {
      const n = (seen.get(p.anchor) ?? 0) + 1;
      seen.set(p.anchor, n);
      return { anchor: n === 1 ? p.anchor : `${p.anchor} #${n}`, text: p.text.slice(0, 8000) };
    });
}

export type Draft = {
  type: "mcq" | "true_false";
  prompt: string;
  explanation: string;
  options: { label: string; isCorrect: boolean }[];
};

/** Câu AI sinh → đầu vào của `createQuestion`; câu sai dạng thì bỏ. */
export function questionInput(q: Draft) {
  const prompt = text(q.prompt);
  const options = (q.options ?? []).map((o) => ({ label: text(o.label), isCorrect: !!o.isCorrect })).filter((o) => o.label);
  const correct = options.filter((o) => o.isCorrect).length;
  if (!prompt || !correct) return null;
  if (q.type === "true_false" && (options.length !== 2 || correct !== 1)) return null;
  if (q.type === "mcq" && (options.length < 2 || correct === options.length)) return null;
  return { type: q.type, prompt, explanation: text(q.explanation) || undefined, options };
}

/** Bài đọc cụt: ít hơn 3 mục, hoặc thân bài quá ngắn để dạy được một ý. */
export const isThin = (r: Reading) => r.sections.length < 3 || r.sections.reduce((n, s) => n + s.body.length, 0) < 1500;

/** AI hay để đáp án đúng ở đầu, nên xáo thứ tự. */
export function shuffleOptions<T>(options: T[], random: () => number = Math.random): T[] {
  const out = [...options];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Chữ trơn để so hai đoạn: bỏ dấu markdown, dấu nháy, hoa thường, khoảng trắng thừa. */
export const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/[*_`"'“”‘’«»]/g, "").replace(/\s+/g, " ").trim();

export type Term = { term: string; meaning: string; example?: string };

/** Thẻ ôn: chỉ giữ thuật ngữ thật sự có trong bài, mỗi thuật ngữ một thẻ. */
export function cleanTerms(raw: unknown, body: string): Term[] {
  const all = (raw as { terms?: unknown } | null)?.terms;
  const page = plain(body);
  const seen = new Set<string>();
  return (Array.isArray(all) ? all : []).flatMap((t: { term?: unknown; meaning?: unknown; example?: unknown } | null): Term[] => {
    const term = text(t?.term).replace(/[*_`]/g, "").slice(0, 200);
    const meaning = text(t?.meaning).slice(0, 500);
    const key = plain(term);
    if (!term || !meaning || seen.has(key) || !page.includes(key)) return [];
    seen.add(key);
    const example = text(t?.example).slice(0, 1000);
    return [{ term, meaning, ...(example && { example }) }];
  });
}
