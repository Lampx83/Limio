/** Từ điển của khoá: mỗi dòng bảng từ hay mỗi mục (tiêu đề cấp 3 có neo, vd một thành ngữ) tra được rồi nhảy thẳng tới bài. Hàm thuần. */
const EXTRAS = ["reading", "meaning", "example", "exampleReading", "exampleMeaning", "note", "audioUrl", "exampleAudioUrl"] as const;
export type Card = { term: string } & Partial<Record<(typeof EXTRAS)[number], string>>;
/** anchor rỗng: dòng bảng từ không có tiêu đề riêng, dẫn tới đầu bài. */
export type Heading = { text: string; lessonId: string; lessonTitle: string; anchor: string } & Omit<Card, "term">;
export type Matched = "name" | "reading" | "meaning" | "example" | "lesson";
export type Found = Heading & { matched: Matched };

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

const record = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

/** Các dòng của khối bảng từ (`vocab_list`); dòng không có từ thì bỏ. */
export function cardsOf(payload: unknown): Card[] {
  const items = record(payload).items;
  return (Array.isArray(items) ? items : []).flatMap((raw) => {
    const it = record(raw);
    const text = (k: string) => (typeof it[k] === "string" && (it[k] as string).trim() ? (it[k] as string) : null);
    const term = text("term");
    return term ? [{ term, ...Object.fromEntries(EXTRAS.flatMap((k) => (text(k) ? [[k, text(k)!]] : []))) }] : [];
  });
}

export function headingIndex(lessons: { id: string; title: string; html: string[]; cards?: Card[] }[]): Heading[] {
  return lessons.flatMap((l) => {
    const left = new Map((l.cards ?? []).map((c) => [words(c.term).join(" "), c]));
    const entry = (text: string, anchor: string, card?: Card): Heading => ({
      text,
      lessonId: l.id,
      lessonTitle: l.title,
      anchor,
      ...Object.fromEntries(EXTRAS.flatMap((k) => (card?.[k] ? [[k, card[k]]] : []))),
    });
    const headings = l.html.flatMap((body) =>
      [...body.matchAll(HEADING)].flatMap((m) => {
        const text = plain(m[2]!).replace(/^\d+[.)]\s*/, "");
        if (!text) return [];
        const key = words(text).join(" ");
        const card = left.get(key);
        left.delete(key);
        return [entry(text, m[1]!, card)];
      }),
    );
    return [...headings, ...[...left.values()].map((c) => entry(c.term, "", c))];
  });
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

const holds = (have: string[], wanted: string[]) => wanted.every((w) => have.some((h) => h.startsWith(w)));

const HAN = /\p{Script=Han}/u;
const tight = (text: string) => text.replace(/\s+/g, "");
/** Pinyin để so: bỏ dấu thanh, số thanh, khoảng cách; «v» gõ thay «ü». */
const pinyinKey = (text: string) => words(text).join("").replace(/\d/g, "").replace(/v/g, "u");

/** Đủ để tìm: hai ký tự, hoặc một chữ Hán. */
export const canSearch = (query: string) => query.trim().length >= 2 || HAN.test(query);

type Hit = { rank: number; matched: Matched };
const near = (have: string, wanted: string, inside: number) => (have === wanted ? 0 : have.startsWith(wanted) ? 1 : have.includes(wanted) ? inside : null);

/** Chữ Hán viết liền nên so theo đoạn chữ, không tách từ. */
function matchHan(entry: Heading, wanted: string): Hit | null {
  const rank = near(tight(entry.text), wanted, 2);
  if (rank !== null) return { rank, matched: "name" };
  const rest = [["meaning", entry.meaning], ["example", entry.example], ["lesson", entry.lessonTitle]] as const;
  const at = rest.findIndex(([, text]) => text && tight(text).includes(wanted));
  return at < 0 ? null : { rank: 3 + at, matched: rest[at]![0] };
}

function matchLatin(entry: Heading, wanted: string[], pinyin: string): Hit | null {
  const phrase = wanted.join(" ");
  const usable = phrase.length >= 2;
  const name = words(entry.text);
  if (usable && holds(name, wanted)) {
    const bare = core(name);
    return { rank: bare === phrase ? 0 : bare.startsWith(phrase) ? 1 : 2, matched: "name" };
  }
  const sound = entry.reading && pinyin.length >= 2 ? near(pinyinKey(entry.reading), pinyin, 3.5) : null;
  if (sound !== null) return { rank: sound, matched: "reading" };
  if (!usable) return null;
  const rest = [["meaning", entry.meaning], ["example", entry.example], ["lesson", entry.lessonTitle]] as const;
  const at = rest.findIndex(([, text]) => text && holds(words(text), wanted));
  return at < 0 ? null : { rank: 3 + at, matched: rest[at]![0] };
}

export function findHeadings(index: Heading[], query: string, limit = 20): Found[] {
  if (!canSearch(query)) return [];
  const han = HAN.test(query) ? tight(query) : null;
  const wanted = words(query).filter((w) => !ARTICLES.has(w));
  const pinyin = pinyinKey(query);
  return index
    .flatMap((entry, order) => {
      const hit = han ? matchHan(entry, han) : matchLatin(entry, wanted, pinyin);
      return hit ? [{ entry: { ...entry, matched: hit.matched }, order, rank: hit.rank }] : [];
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.entry);
}

export const lessonHref = (slug: string, h: Heading) => `/learn/${slug}/lessons/${h.lessonId}${h.anchor ? `#${h.anchor}` : ""}`;

/** Bảng A–Z: theo phiên âm nếu có, không thì theo tên mục (không kể mạo từ); không bắt đầu bằng chữ Latin thì vào «#». */
export function groupByLetter<T extends Heading>(index: T[]): { letter: string; entries: T[] }[] {
  const sorted = index.map((entry) => ({ entry, key: entry.reading ? words(entry.reading).join(" ") : core(words(entry.text)) })).sort((a, b) => a.key.localeCompare(b.key, "en"));
  const groups = new Map<string, T[]>();
  for (const { entry, key } of sorted) {
    const letter = /^[a-z]/.test(key) ? key[0]!.toUpperCase() : "#";
    groups.set(letter, [...(groups.get(letter) ?? []), entry]);
  }
  return [...groups].map(([letter, entries]) => ({ letter, entries })).sort((a, b) => (a.letter === "#" ? -1 : b.letter === "#" ? 1 : a.letter.localeCompare(b.letter, "en")));
}

/** Kết quả tra từ mà người học đã bấm mở: nhớ 10 mục gần nhất (lưu ở máy người học, theo khoá). */
export const RECENT_MAX = 10;
const KEEP = ["text", "lessonId", "lessonTitle", "anchor", ...EXTRAS] as const;
const sameHit = (a: Heading, b: Heading) => a.lessonId === b.lessonId && a.anchor === b.anchor && a.text === b.text;

function slim(h: Heading): Heading {
  const out: Record<string, string> = {};
  for (const k of KEEP) if (typeof h[k as keyof Heading] === "string") out[k] = h[k as keyof Heading] as string;
  return out as unknown as Heading;
}

/** Thêm `hit` vào đầu danh sách; mục đã có thì nhảy lên đầu; chỉ giữ RECENT_MAX mục. */
export function rememberRecent(list: Heading[], hit: Heading): Heading[] {
  const mine = slim(hit);
  return [mine, ...list.filter((h) => !sameHit(h, mine))].slice(0, RECENT_MAX);
}

/** Đọc danh sách đã lưu; chuỗi hỏng hay sai dạng thì coi như chưa có gì. */
export function readRecent(raw: string | null): Heading[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((h): h is Heading => !!h && typeof h.text === "string" && typeof h.lessonId === "string" && typeof h.lessonTitle === "string" && typeof h.anchor === "string")
      .map(slim)
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}
