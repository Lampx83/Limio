/**
 * Gom tiến độ học liệu theo từng Book cho trang /admin/tien-do-hoc-lieu.
 *
 * Mỗi luồng sinh học liệu tự đẩy một «dự án» lên Redis (`ops:content-progress:<mã>`, khuôn `Project`).
 * Dự án là đơn vị của luồng (HSK 1–3 một dự án, HSK 4–9 một dự án, English Idioms Book 1…), còn thầy muốn xem
 * theo Book: mỗi sách đang có gì, thiếu gì. Hàm ở đây tách/gộp dự án thành Book, không sửa script đẩy của luồng nào.
 * Xem docs/van-hanh/tien-do-hoc-lieu.md.
 */

import type { Report } from "@/lib/courseMaterials";

export type StageState = "done" | "partial" | "todo" | "na";
export type Cell = { state: StageState; detail?: string; /** Tệp của ô (ảnh, audio, clip): có thì bấm chấm để xem. */ href?: string };
export type Row = { label: string; sub?: string; cells: Record<string, Cell>; links?: { label: string; href: string }[] };
export type Group = {
  id: string;
  title: string;
  note?: string;
  /** Gập lại mặc định (bảng dài). */
  collapsed?: boolean;
  columns: { key: string; label: string }[];
  rows: Row[];
};
/** Một công đoạn đếm số (luồng không có bảng từng ô, ví dụ Vietnamese Idioms). */
export type ProgressItem = { label: string; done: number; total: number; note?: string };
/** Một tiến trình đang sinh học liệu trên máy chủ. `busy` = vừa ghi nhật ký, `idle` = bật mà đang rảnh, `done` = đã làm xong việc. */
export type Worker = { name: string; host: string; job: string; file: string; state: "busy" | "idle" | "on" | "done" | "off"; at?: string; last?: string };
export type Project = {
  id: string;
  title: string;
  subtitle?: string;
  updatedAt: string;
  link?: { label: string; href: string };
  stats?: { label: string; value: string; hint?: string }[];
  pipelines?: { name: string; status: string; note?: string }[];
  forecast?: { text: string; assumptions?: string[] };
  groups?: Group[];
  progress?: ProgressItem[];
  workers?: Worker[];
  /** Báo cáo việc sinh học liệu, mới nhất trước. */
  reports?: { at: string; title: string; body?: string }[];
  notes?: string[];
  /** Mã giáo trình mà dự án này thuộc về (xem courseProfiles.ts); không đặt thì đoán theo tên. */
  course?: string;
  /** Số đo và trạng thái từng bước: bước cùng khoá thay số đếm từ bài học, khoá mới thì thêm vào. */
  steps?: Report["steps"];
};

/** Các phần của một Book, là cột của bảng tổng quan. */
export const PARTS = [
  { key: "bai", label: "Bài" },
  { key: "anh", label: "Ảnh" },
  { key: "phim", label: "Phim" },
  { key: "am", label: "Âm thanh" },
  { key: "sach", label: "Sách lật" },
  { key: "web", label: "Lên web" },
  { key: "khac", label: "Khác" },
] as const;
export type PartKey = (typeof PARTS)[number]["key"];
export type PartCount = { done: number; partial: number; total: number };

/** Xếp một công đoạn (tên cột hoặc tên mục đếm) vào phần của Book. Thứ tự luật quan trọng: «Lời nhắc ảnh» là việc soạn, «kịch bản phim» là văn bản. */
export function partOf(label: string): PartKey {
  const s = label.toLowerCase();
  if (/sách lật/.test(s)) return "sach";
  if (/lên (limio|web)|đã đăng/.test(s)) return "web";
  if (/âm thanh|audio|giọng đọc/.test(s)) return "am";
  if (/bài hát|3d|\bar\b|bài nói|talk/.test(s)) return "khac";
  if (/lời nhắc ảnh|kịch bản|văn bản|nguồn gốc/.test(s)) return "bai";
  // «ảnh» đứng riêng, không phải đuôi của «cảnh»
  if (/(^|[\s:(+])ảnh|khung hình|chân dung|thẻ từ/.test(s)) return "anh";
  if (/phim|clip|ráp/.test(s)) return "phim";
  return "bai";
}

export type Family = { id: string; title: string; total?: number; bookLabel: (n: number) => string };

/** Họ khoá đã biết và số Book dự kiến (English 35, Vietnamese 12 trước theo docs/hoc-lieu/vietnamese-idioms/10-lo-trinh-12-book.md, HSK 1–9). */
export const FAMILIES: Family[] = [
  { id: "english-idioms", title: "English Idioms", total: 35, bookLabel: (n) => `Book ${n}` },
  { id: "vietnamese-idioms", title: "Vietnamese Idioms", total: 12, bookLabel: (n) => `Book ${n}` },
  { id: "hsk", title: "HSK", total: 9, bookLabel: (n) => `HSK ${n}` },
  { id: "english-global", title: "English Global", bookLabel: (n) => `Book ${n}` },
];

export function familyOf(p: Pick<Project, "id" | "title" | "course">): Family {
  const declared = FAMILIES.find((f) => f.id === p.course);
  if (declared) return declared;
  const s = `${p.id} ${p.title}`.toLowerCase();
  if (/english[- ]global|tieng-anh|tiếng anh \d/.test(s)) return FAMILIES[3]!;
  if (/idiom/.test(s) && /vietnamese|tiếng việt/.test(s)) return FAMILIES[1]!;
  if (/idiom/.test(s)) return FAMILIES[0]!;
  if (/hsk/.test(s)) return FAMILIES[2]!;
  return { id: p.id, title: p.title, bookLabel: () => p.title };
}

export type Book = {
  key: string;
  family: Family;
  number: number;
  label: string;
  project: Project;
  groups: Group[];
  progress: ProgressItem[];
  parts: Partial<Record<PartKey, PartCount>>;
  pct: number;
};

export type FamilyView = { family: Family; books: Book[]; notStarted: number[] };

const num = (re: RegExp, s: string) => {
  const m = s.match(re);
  return m ? Number(m[1]) : null;
};

/** Số Book mà một bảng thuộc về; null = bảng chung của dự án. */
function groupBook(g: Group, family: Family, projectBook: number): number | null {
  if (family.id === "hsk") return num(/^units-(\d+)$/, g.id) ?? (g.id === "framework" ? null : num(/^HSK (\d+)\b/, g.title));
  return num(/^Book (\d+)\b/i, g.title) ?? projectBook;
}

function addPart(parts: Book["parts"], key: PartKey, done: number, partial: number, total: number) {
  const c = (parts[key] ??= { done: 0, partial: 0, total: 0 });
  c.done += done;
  c.partial += partial;
  c.total += total;
}

export function countParts(groups: Group[], progress: ProgressItem[]): Book["parts"] {
  const parts: Book["parts"] = {};
  for (const g of groups)
    for (const col of g.columns) {
      const key = partOf(col.label);
      for (const r of g.rows) {
        const st = r.cells[col.key]?.state ?? "todo";
        if (st === "na") continue;
        addPart(parts, key, st === "done" ? 1 : 0, st === "partial" ? 1 : 0, 1);
      }
    }
  for (const it of progress) {
    if (!(it.total > 0)) continue;
    const done = Math.min(Math.max(it.done, 0), it.total);
    addPart(parts, partOf(it.label), done, 0, it.total);
  }
  return parts;
}

/** % hoàn thành: ô «… hoàn thành» có % của dự án một Book thì lấy đúng số đó (để khớp trang chi tiết); còn lại là trung bình các phần, mỗi phần nặng như nhau. */
function bookPct(project: Project, single: boolean, number: number, parts: Book["parts"]): number {
  const stat = project.stats?.find((s) => /hoàn thành/i.test(s.label) && /\d+\s*%/.test(s.value) && (single || new RegExp(`\\b${number}\\b`).test(s.label)));
  if (stat) return Number(stat.value.match(/(\d+)\s*%/)![1]);
  const fr = Object.values(parts).filter((c) => c.total > 0).map((c) => c.done / c.total);
  return fr.length ? Math.round((100 * fr.reduce((a, b) => a + b, 0)) / fr.length) : 0;
}

/** Hàng «Khung theo cấp» của HSK N đi kèm Book HSK N. */
function frameworkFor(groups: Group[], n: number): Group[] {
  return groups
    .filter((g) => g.id === "framework")
    .map((g) => ({ ...g, rows: g.rows.filter((r) => num(/^HSK (\d+)\b/, r.label) === n) }))
    .filter((g) => g.rows.length > 0);
}

/** Tách/gộp dự án thành Book. Hai dự án cùng báo một Book (HSK 1–3 từng đẩy hai khoá trùng) thì lấy dự án cập nhật sau. */
export function buildBooks(projects: Project[]): { families: FamilyView[]; others: Project[] } {
  const byKey = new Map<string, Book>();
  const others: Project[] = [];
  const time = (p: Project) => new Date(p.updatedAt).getTime() || 0;
  for (const p of projects) {
    const family = familyOf(p);
    if (!FAMILIES.includes(family)) {
      others.push(p);
      continue;
    }
    const projectBook = num(/\bBook (\d+)\b/i, p.title) ?? 1;
    const groups = p.groups ?? [];
    const numbers = new Set<number>();
    for (const g of groups) {
      const n = groupBook(g, family, projectBook);
      if (n != null) numbers.add(n);
    }
    if (family.id !== "hsk" && (numbers.size === 0 || (p.progress?.length ?? 0) > 0)) numbers.add(projectBook);
    for (const n of numbers) {
      const own = groups.filter((g) => groupBook(g, family, projectBook) === n);
      const bookGroups = family.id === "hsk" ? [...frameworkFor(groups, n), ...own] : own;
      const progress = n === projectBook ? (p.progress ?? []).filter((it) => !/^cả khoá/i.test(it.label)) : [];
      const parts = countParts(bookGroups, progress);
      const book: Book = {
        key: `${family.id}-${n}`,
        family,
        number: n,
        label: family.bookLabel(n),
        project: p,
        groups: bookGroups,
        progress,
        parts,
        pct: bookPct(p, numbers.size === 1, n, parts),
      };
      const prev = byKey.get(book.key);
      if (!prev || time(p) > time(prev.project)) byKey.set(book.key, book);
    }
  }
  const families = FAMILIES.map((family) => {
    const books = [...byKey.values()].filter((b) => b.family === family).sort((a, b) => a.number - b.number);
    const have = new Set(books.map((b) => b.number));
    const notStarted: number[] = [];
    for (let n = 1; n <= (family.total ?? 0); n++) if (!have.has(n)) notStarted.push(n);
    return { family, books, notStarted };
  });
  return { families, others };
}

/** «2–12» hay «2, 5, 7–9» cho danh sách số Book chưa bắt đầu. */
export function ranges(ns: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ns.length; ) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j]! + 1) j++;
    out.push(i === j ? `${ns[i]}` : `${ns[i]}–${ns[j]}`);
    i = j + 1;
  }
  return out.join(", ");
}

/** Ô số liệu dự án dành cho Book đang xem: bỏ ô nói về cấp HSK khác. */
export function statsFor(book: Book): NonNullable<Project["stats"]> {
  const stats = book.project.stats ?? [];
  if (book.family.id !== "hsk") return stats;
  return stats.filter((s) => {
    const n = num(/^HSK (\d+)\b/, s.label);
    return n == null || n === book.number;
  });
}
