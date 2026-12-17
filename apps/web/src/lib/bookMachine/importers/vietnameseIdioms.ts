import type { Ledger } from "../types";

export interface VietnameseBook1 {
  idioms: {
    n: number;
    lesson: number;
    lesson_name: string;
    idiom: string;
    type: string;
    meaning_vi: string;
    meaning_en?: string;
    source?: { status?: string } | null;
    confidence?: string | number | null;
  }[];
}

/**
 * Sổ cái của Vietnamese Idioms Book 1: 1 thành ngữ hoặc tục ngữ là 1 hạt nhân, mỗi giá trị `lesson` là một Lesson.
 * Trạng thái nguồn giữ đúng như dữ liệu («chưa xác minh» vẫn là chưa xác minh), máy không tự nâng lên.
 */
export function ledgerFromVietnameseBook1(book: VietnameseBook1): Ledger {
  const ledger: Ledger = {
    seriesKey: "vietnamese-idioms",
    title: "Vietnamese Idioms",
    nuclei: [],
    groups: [{ code: "b1", tier: "book", title: "Book 1", orderIndex: 1, parentCode: null }],
    placements: [],
    relations: [],
    gaps: ["Kế hoạch 12 Book chỉ có trong tài liệu, chưa vào dữ liệu", "Không có Collection: sách mới có 1 Book"],
  };

  const lessonNumbers: number[] = [];
  const counts = new Map<number, number>();
  for (const item of book.idioms) {
    if (!counts.has(item.lesson)) {
      lessonNumbers.push(item.lesson);
      ledger.groups.push({ code: `l${item.lesson}`, tier: "lesson", title: item.lesson_name, orderIndex: item.lesson, parentCode: "b1" });
    }
    const position = (counts.get(item.lesson) ?? 0) + 1;
    counts.set(item.lesson, position);
    const key = String(item.n);
    ledger.nuclei.push({
      key,
      kind: "idiom",
      label: item.idiom,
      data: { type: item.type, meaning_vi: item.meaning_vi, meaning_en: item.meaning_en ?? null, sourceStatus: item.source?.status ?? null, confidence: item.confidence ?? null },
    });
    ledger.placements.push({ lessonCode: `l${item.lesson}`, nucleusKey: key, position });
  }

  const sorted = [...lessonNumbers].sort((a, b) => a - b);
  ledger.relations = sorted.slice(1).map((n, i) => ({
    kind: "sequence",
    fromType: "group",
    fromCode: `l${sorted[i]}`,
    toType: "group",
    toCode: `l${n}`,
    source: "thứ tự bài trong book1.json",
  }));
  return ledger;
}
