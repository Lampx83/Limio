import type { Ledger, LedgerGroup, LedgerRelation } from "../types";

export interface IdiomSyllabus {
  lessons: {
    n: number;
    title: string;
    family: string;
    idioms: { id: string; i: string; m: string; level: number; qq?: number | null }[];
  }[];
}

/** Số Lesson một Book và số Book một Collection: đúng luật của scripts/content/english-idioms/syllabus/parts.py và tên «Bộ» thầy đặt 08/12/2026. */
const LESSONS_PER_BOOK = 5;
const BOOKS_PER_COLLECTION = 5;
const SOURCE = "thứ tự trong đề cương";

/** Chia Lesson thành Book như `parts.py`: 5 bài một Book, Book cuối chỉ có 1 bài thì nhập vào Book trước. */
function partsOf<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += LESSONS_PER_BOOK) out.push(items.slice(i, i + LESSONS_PER_BOOK));
  if (out.length > 1 && out[out.length - 1]!.length === 1) {
    const last = out.pop()!;
    out[out.length - 1] = [...out[out.length - 1]!, ...last];
  }
  return out;
}

/**
 * Sổ cái của English Idioms từ đề cương: 1 thành ngữ là 1 hạt nhân, 6 hạt nhân một Lesson, 5 Lesson một Book,
 * 5 Book một Collection. Book có dưới 5 bài («Extra») không thuộc Collection nào. Quan hệ duy nhất có dữ liệu thật là thứ tự.
 */
export function ledgerFromIdiomSyllabus(syllabus: IdiomSyllabus, bookNames: Record<string, string>): Ledger {
  const ledger: Ledger = {
    seriesKey: "english-idioms",
    title: "English Idioms",
    nuclei: [],
    groups: [],
    placements: [],
    relations: [],
    gaps: ["Quan hệ bài ôn lấy mẫu từ Book trước: chưa có dữ liệu", "Họ tình huống (family) chỉ nằm trong data của hạt nhân, chưa thành quan hệ"],
  };

  for (const lesson of syllabus.lessons) {
    lesson.idioms.forEach((idiom, index) => {
      ledger.nuclei.push({
        key: idiom.id,
        kind: "idiom",
        label: idiom.i,
        data: { meaning: idiom.m, level: idiom.level, family: lesson.family, qq: idiom.qq ?? null },
      });
      ledger.placements.push({ lessonCode: `l${lesson.n}`, nucleusKey: idiom.id, position: index + 1 });
    });
  }

  const books = partsOf(syllabus.lessons);
  const fullBooks = books.map((b, i) => ({ lessons: b, number: i + 1 })).filter((b) => b.lessons.length >= LESSONS_PER_BOOK);
  const collectionOf = new Map<number, string>();
  fullBooks.forEach((b, i) => collectionOf.set(b.number, `c${Math.floor(i / BOOKS_PER_COLLECTION) + 1}`));
  const collectionCount = Math.ceil(fullBooks.length / BOOKS_PER_COLLECTION);

  const groups: LedgerGroup[] = [];
  for (let j = 1; j <= collectionCount; j++) groups.push({ code: `c${j}`, tier: "collection", title: `Collection ${j}`, orderIndex: j, parentCode: null });
  books.forEach((lessons, i) => {
    const number = i + 1;
    groups.push({ code: `b${number}`, tier: "book", title: bookNames[String(number)] ?? `Book ${number}`, orderIndex: number, parentCode: collectionOf.get(number) ?? null });
    for (const lesson of lessons) groups.push({ code: `l${lesson.n}`, tier: "lesson", title: lesson.title, orderIndex: lesson.n, parentCode: `b${number}` });
  });
  ledger.groups = groups;

  const chain = (tier: LedgerGroup["tier"]): LedgerRelation[] => {
    const ordered = groups.filter((g) => g.tier === tier).sort((a, b) => a.orderIndex - b.orderIndex);
    return ordered.slice(1).map((g, i) => ({ kind: "sequence", fromType: "group", fromCode: ordered[i]!.code, toType: "group", toCode: g.code, source: SOURCE }));
  };
  ledger.relations = [...chain("lesson"), ...chain("book"), ...chain("collection")];
  return ledger;
}
