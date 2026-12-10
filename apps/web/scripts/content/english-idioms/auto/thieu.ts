/** Đọc html một bài, trả những thành ngữ còn thiếu tranh hoặc thiếu tiếng đọc. */
export type Missing = { n: number; name: string; meaning: string; examples: string[]; picture: boolean; audio: boolean };

const clean = (s: string) =>
  s.replace(/<[^>]+>/g, "").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export function missingMedia(html: string): Missing[] {
  return html.split(/(?=<h3 id="muc-\d+-)/).flatMap((part) => {
    const head = /^<h3 id="muc-(\d+)-[^"]*"[^>]*>([\s\S]*?)<\/h3>/.exec(part);
    if (!head || !part.includes("<strong>Examples</strong>")) return [];
    const picture = !part.includes("<img") && !part.includes("data-picture=");
    const audio = !part.includes("<audio");
    const meaning = clean(/<p[^>]*><strong>[^<]*<\/strong>\s*—\s*([\s\S]*?)<\/p>/.exec(part)?.[1] ?? "").replace(/\.$/, "");
    if (!(picture || audio) || !meaning) return [];
    const list = /<strong>Examples<\/strong>\s*<\/p>\s*<ul[^>]*>([\s\S]*?)<\/ul>/.exec(part)?.[1] ?? "";
    const examples = [...list.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => clean(m[1]!));
    return [{ n: Number(head[1]), name: clean(head[2]!).replace(/^\d+\.\s*/, ""), meaning, examples, picture, audio }];
  });
}
