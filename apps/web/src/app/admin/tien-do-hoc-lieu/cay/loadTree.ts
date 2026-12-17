import { prisma } from "@feedbackme/db";
import { coverageForLessons, idiomLessonMatch } from "@/lib/bookMachine/coverage";
import { prismaLedgerStore } from "@/lib/bookMachine/prismaStore";
import { loadLedger } from "@/lib/bookMachine/save";
import type { Ledger, LedgerGroup } from "@/lib/bookMachine/types";
import type { ComponentKey } from "@/lib/courseProfiles";
import { loadLessonRows, loadProfiles } from "../loadMaterials";

export interface TreeLesson {
  code: string;
  title: string;
  nuclei: { key: string; label: string; kind: string }[];
  /** false = giáo trình này chưa có cách ghép bài với web, hoặc chưa có bài web khớp: hiện «chưa đo» chứ không phải «thiếu» */
  webMeasured: boolean;
  have: Partial<Record<ComponentKey, boolean>>;
}
export interface TreeBook {
  code: string;
  title: string;
  lessons: TreeLesson[];
}
export interface TreeCollection {
  code: string;
  title: string;
  books: TreeBook[];
}
export interface TreeData {
  title: string;
  gaps: string[];
  collections: TreeCollection[];
  looseBooks: TreeBook[];
  kindCounts: Record<string, number>;
}

/** Giáo trình nào đã có cách ghép Lesson của sổ cái với bài trên web. Các giáo trình khác hiện «chưa đo». */
const WEB_COURSE: Record<string, string> = { "english-idioms": "english-idioms" };

export function buildTree(ledger: Ledger, coverage: Map<string, { webLesson: string | null; have: TreeLesson["have"] }>): TreeData {
  const order = (a: LedgerGroup, b: LedgerGroup) => a.orderIndex - b.orderIndex;
  const nucleusByKey = new Map(ledger.nuclei.map((n) => [n.key, n]));
  const lessonsOf = (bookCode: string): TreeLesson[] =>
    ledger.groups
      .filter((g) => g.tier === "lesson" && g.parentCode === bookCode)
      .sort(order)
      .map((g) => {
        const cov = coverage.get(g.code);
        return {
          code: g.code,
          title: g.title,
          nuclei: ledger.placements
            .filter((p) => p.lessonCode === g.code)
            .sort((a, b) => a.position - b.position)
            .map((p) => nucleusByKey.get(p.nucleusKey))
            .filter((n): n is NonNullable<typeof n> => !!n)
            .map((n) => ({ key: n.key, label: n.label, kind: n.kind })),
          webMeasured: !!cov?.webLesson,
          have: cov?.have ?? {},
        };
      });
  const bookOf = (g: LedgerGroup): TreeBook => ({ code: g.code, title: g.title, lessons: lessonsOf(g.code) });
  const books = ledger.groups.filter((g) => g.tier === "book").sort(order);
  const kindCounts: Record<string, number> = {};
  for (const n of ledger.nuclei) kindCounts[n.kind] = (kindCounts[n.kind] ?? 0) + 1;
  return {
    title: ledger.title,
    gaps: ledger.gaps,
    kindCounts,
    collections: ledger.groups
      .filter((g) => g.tier === "collection")
      .sort(order)
      .map((c) => ({ code: c.code, title: c.title, books: books.filter((b) => b.parentCode === c.code).map(bookOf) })),
    looseBooks: books.filter((b) => b.parentCode === null).map(bookOf),
  };
}

export async function loadSeriesKeys(): Promise<{ key: string; title: string }[]> {
  return prisma.bmSeries.findMany({ select: { key: true, title: true }, orderBy: { title: "asc" } });
}

/** Cây của một giáo trình; null khi sổ cái chưa được nhập. */
export async function loadTree(seriesKey: string): Promise<TreeData | null> {
  const ledger = await loadLedger(prismaLedgerStore(prisma), seriesKey);
  if (!ledger) return null;
  const coverage = new Map<string, { webLesson: string | null; have: TreeLesson["have"] }>();
  const course = WEB_COURSE[seriesKey];
  if (course) {
    const rows = (await loadLessonRows(await loadProfiles())).filter((r) => r.courseSlug === course);
    for (const l of coverageForLessons(ledger, rows, idiomLessonMatch).lessons) coverage.set(l.lessonCode, l);
  }
  return buildTree(ledger, coverage);
}
