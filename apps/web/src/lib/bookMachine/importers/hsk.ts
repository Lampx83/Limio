import type { Ledger } from "../types";

export interface HskRow {
  /** slug khoá, dạng `hsk-N-goc` */
  course: string;
  lessonTitle: string;
  /** id bài trên web: mã Lesson của sổ cái dựa vào đây nên không dịch khi có bài chen vào hay bị ẩn */
  lessonId: string;
  /** thứ tự bài trong khoá, đếm từ 1 (chương trước rồi bài trong chương), chỉ tính bài có khối từ vựng */
  lessonOrder: number;
  terms: string[];
}

const COURSE = /^hsk-([1-9])-goc$/;

/**
 * Sổ cái của HSK từ các khối `vocab_list` trên web: mỗi từ là một hạt nhân đặt ở bài đầu tiên có nó; mỗi khoá `hsk-N-goc`
 * là một Book `hskN`; bài là bài có khối từ vựng. Ngữ pháp chưa có nguồn có cấu trúc nên không nhập, chỉ ghi vào `gaps`.
 */
export function ledgerFromHskRows(rows: HskRow[]): Ledger {
  const ledger: Ledger = {
    seriesKey: "hsk",
    title: "HSK",
    nuclei: [],
    groups: [],
    placements: [],
    relations: [],
    gaps: [
      "Điểm ngữ pháp HSK: chưa có nguồn dữ liệu có cấu trúc để nhập",
      "Chỉ tính bài có khối từ vựng; thứ tự bài lấy theo thứ tự trên web",
      "Không có Collection: mỗi cấp là một Book",
    ],
  };

  const levels = new Set<number>();
  for (const row of rows) {
    const m = COURSE.exec(row.course);
    if (!m) throw new Error(`Khoá «${row.course}» không phải hsk-N-goc, không nhập được vào sổ cái HSK`);
    levels.add(Number(m[1]));
  }
  const sortedLevels = [...levels].sort((a, b) => a - b);
  for (const level of sortedLevels) ledger.groups.push({ code: `hsk${level}`, tier: "book", title: `HSK ${level}`, orderIndex: level, parentCode: null });

  const sortedRows = [...rows].sort((a, b) => a.course.localeCompare(b.course) || a.lessonOrder - b.lessonOrder);
  const seen = new Set<string>();
  const lessonsByLevel = new Map<number, string[]>();
  for (const row of sortedRows) {
    const level = Number(COURSE.exec(row.course)![1]);
    const code = `hsk${level}-${row.lessonId}`;
    ledger.groups.push({ code, tier: "lesson", title: row.lessonTitle, orderIndex: row.lessonOrder, parentCode: `hsk${level}` });
    lessonsByLevel.set(level, [...(lessonsByLevel.get(level) ?? []), code]);
    let position = 0;
    for (const raw of row.terms ?? []) {
      const term = raw.trim();
      if (!term || seen.has(term)) continue;
      seen.add(term);
      ledger.nuclei.push({ key: term, kind: "vocab", label: term, data: { level } });
      ledger.placements.push({ lessonCode: code, nucleusKey: term, position: ++position });
    }
  }

  for (const codes of lessonsByLevel.values()) {
    codes.slice(1).forEach((code, i) => ledger.relations.push({ kind: "sequence", fromType: "group", fromCode: codes[i]!, toType: "group", toCode: code, source: "thứ tự bài trên web" }));
  }
  sortedLevels.slice(1).forEach((level, i) =>
    ledger.relations.push({ kind: "sequence", fromType: "group", fromCode: `hsk${sortedLevels[i]}`, toType: "group", toCode: `hsk${level}`, source: "cấp độ HSK tăng dần" }),
  );
  return ledger;
}
