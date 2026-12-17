import type { ComponentKey } from "../courseProfiles";
import type { LessonRow } from "../courseMaterials";
import type { Ledger, LedgerGroup } from "./types";

export interface LessonCoverage {
  lessonCode: string;
  /** tiêu đề bài web khớp Lesson này; null khi chưa có bài web nào khớp */
  webLesson: string | null;
  /** có/thiếu theo `LessonRow.has`; rỗng khi chưa đo được */
  have: Partial<Record<ComponentKey, boolean>>;
}

export interface CoverageResult {
  lessons: LessonCoverage[];
  /** mã Lesson của sổ cái không có bài web khớp */
  unmatchedLedger: string[];
  /** «Chương / Bài» web không khớp Lesson nào của sổ cái (bài mở đầu, bài ôn…) */
  unmatchedWeb: string[];
}

const COMPONENT_KEYS: ComponentKey[] = ["chu", "tu", "am", "baitap", "tranh", "phim"];
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** English Idioms: bài web có tên «Lesson 1 · <tiêu đề>»; khớp phần sau dấu « · » với tiêu đề Lesson trong đề cương. */
export function idiomLessonMatch(group: LedgerGroup, row: LessonRow): boolean {
  const at = row.lessonTitle.indexOf("·");
  if (at < 0 || !/^lesson\b/i.test(row.lessonTitle.trim())) return false;
  return norm(row.lessonTitle.slice(at + 1)) === norm(group.title);
}

/** Ghép Lesson của sổ cái với bài web để biết bài nào đã có chữ, tiếng, tranh, phim. Bài nào không ghép được đều được liệt kê. */
export function coverageForLessons(ledger: Ledger, rows: LessonRow[], match: (group: LedgerGroup, row: LessonRow) => boolean): CoverageResult {
  const used = new Set<LessonRow>();
  const lessons: LessonCoverage[] = [];
  const unmatchedLedger: string[] = [];
  for (const group of ledger.groups.filter((g) => g.tier === "lesson")) {
    const row = rows.find((r) => !used.has(r) && match(group, r));
    if (!row) {
      unmatchedLedger.push(group.code);
      lessons.push({ lessonCode: group.code, webLesson: null, have: {} });
      continue;
    }
    used.add(row);
    lessons.push({ lessonCode: group.code, webLesson: row.lessonTitle, have: Object.fromEntries(COMPONENT_KEYS.map((k) => [k, row.has[k] === true])) });
  }
  const unmatchedWeb = rows.filter((r) => !used.has(r)).map((r) => `${r.moduleTitle} / ${r.lessonTitle}`);
  return { lessons, unmatchedLedger, unmatchedWeb };
}
