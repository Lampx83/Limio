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
  /** tiêu đề thô (HTML) của các điểm trong mục «Ngữ pháp» của bài (`<h3 id="muc-ngu-phap-N">`); bài không có mục này thì để trống */
  grammar?: string[];
}

const COURSE = /^hsk-([1-9])-goc$/;

/** «1. {{<span>省得</span>^shěng de}} (Để khỏi)» → «省得 (Để khỏi)»: bỏ số thứ tự, thẻ HTML và phiên âm ghép. */
export function grammarLabel(raw: string): string {
  return raw
    .replace(/\{\{([^{}^]*)\^[^{}]*\}\}/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/^\s*\d+\.\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Sổ cái của HSK từ các khối `vocab_list` trên web: mỗi từ là một đơn vị đặt ở bài đầu tiên có nó; mỗi khoá `hsk-N-goc`
 * là một Book `hskN`; bài là bài có khối từ vựng hoặc mục ngữ pháp. Mỗi điểm ngữ pháp là một đơn vị `grammar` (khoá theo bài và số thứ
 * tự, vì cùng một tiêu đề có thể gặp ở nhiều bài), đặt sau các từ vựng của bài.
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
      "Điểm ngữ pháp lấy từ tiêu đề trong mục Ngữ pháp của bài trên web, chỉ ở bài có mục này; chưa có danh sách điểm ngữ pháp theo đề cương HSK để đối chiếu",
      "Chỉ tính bài có khối từ vựng hoặc mục ngữ pháp; thứ tự bài lấy theo thứ tự trên web",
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
    (row.grammar ?? []).forEach((raw, i) => {
      const label = grammarLabel(raw);
      if (!label) return;
      const key = `${code}:g${i + 1}`;
      ledger.nuclei.push({ key, kind: "grammar", label, data: { level } });
      ledger.placements.push({ lessonCode: code, nucleusKey: key, position: ++position });
    });
  }

  for (const codes of lessonsByLevel.values()) {
    codes.slice(1).forEach((code, i) => ledger.relations.push({ kind: "sequence", fromType: "group", fromCode: codes[i]!, toType: "group", toCode: code, source: "thứ tự bài trên web" }));
  }
  sortedLevels.slice(1).forEach((level, i) =>
    ledger.relations.push({ kind: "sequence", fromType: "group", fromCode: `hsk${sortedLevels[i]}`, toType: "group", toCode: `hsk${level}`, source: "cấp độ HSK tăng dần" }),
  );
  return ledger;
}
