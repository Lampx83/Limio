/** Tìm một mục (tiêu đề cấp 3 có neo) trong cả khoá, vd một thành ngữ, rồi nhảy thẳng tới mục đó trong bài. Hàm thuần. */
export type Heading = { text: string; lessonId: string; lessonTitle: string; anchor: string };

const HEADING = /<h3\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h3>/g;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function plain(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) =>
      code[0] === "#" ? String.fromCodePoint(code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1))) : (NAMED[code.toLowerCase()] ?? whole),
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function headingIndex(lessons: { id: string; title: string; html: string[] }[]): Heading[] {
  return lessons.flatMap((l) =>
    l.html.flatMap((body) =>
      [...body.matchAll(HEADING)].flatMap((m) => {
        const text = plain(m[2]!).replace(/^\d+[.)]\s*/, "");
        return text ? [{ text, lessonId: l.id, lessonTitle: l.title, anchor: m[1]! }] : [];
      }),
    ),
  );
}

function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/['’‘]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const ARTICLES = new Set(["a", "an", "the"]);
const core = (list: string[]) => list.filter((w) => !ARTICLES.has(w)).join(" ");

export function findHeadings(index: Heading[], query: string, limit = 20): Heading[] {
  const wanted = words(query).filter((w) => !ARTICLES.has(w));
  const phrase = wanted.join(" ");
  if (phrase.length < 2) return [];
  return index
    .flatMap((entry, order) => {
      const have = words(entry.text);
      if (!wanted.every((w) => have.some((h) => h.startsWith(w)))) return [];
      const bare = core(have);
      return [{ entry, order, rank: bare === phrase ? 0 : bare.startsWith(phrase) ? 1 : 2 }];
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.entry);
}
