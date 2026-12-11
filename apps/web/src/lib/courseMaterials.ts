/**
 * Học liệu của bốn giáo trình trên một khuôn chung (thầy Lâm 11/12/2026, khuôn lấy từ English Idioms):
 * chọn giáo trình → tổng đã xong bao nhiêu phần trăm, chia bốn phần → từng Book, từng bài đã có gì.
 *
 * Số liệu đếm thẳng từ bài học trong database. Thứ không nằm trong bài (kịch bản, clip đang quay, bài hát…)
 * thì máy làm học liệu báo lên bằng `steps` (xem docs/van-hanh/tien-do-hoc-lieu.md). Hàm ở đây thuần, không gọi DB.
 */

export type CourseKey = "hsk" | "english-global" | "english-idioms" | "vietnamese-idioms";

/** `plannedBooks`: số Book theo kế hoạch; không đặt = chưa chốt, tính trên số Book đã có. */
export const COURSES: { key: CourseKey; title: string; plannedBooks?: number }[] = [
  { key: "hsk", title: "HSK", plannedBooks: 9 },
  { key: "english-global", title: "English Global" },
  { key: "english-idioms", title: "English Idioms", plannedBooks: 35 },
  { key: "vietnamese-idioms", title: "Vietnamese Idioms", plannedBooks: 12 },
];

export const isCourseKey = (s: unknown): s is CourseKey => COURSES.some((c) => c.key === s);

export type PartKey = "chu" | "tranh" | "phim" | "kem";

/** Tỷ trọng là ước lượng công sức (phim tốn máy nhất), cộng lại bằng 100 và hiện trên trang. */
export const PARTS: { key: PartKey; name: string; weight: number }[] = [
  { key: "chu", name: "Chữ và bài học", weight: 15 },
  { key: "tranh", name: "Tranh", weight: 15 },
  { key: "phim", name: "Phim và video", weight: 50 },
  { key: "kem", name: "Sách và sản phẩm kèm", weight: 20 },
];

export const COMPONENTS = [
  { key: "chu", label: "Bài đọc", part: "chu" },
  { key: "tu", label: "Từ, thành ngữ", part: "chu" },
  { key: "am", label: "Tiếng đọc", part: "chu" },
  { key: "baitap", label: "Bài tập", part: "chu" },
  { key: "tranh", label: "Tranh", part: "tranh" },
  { key: "phim", label: "Video", part: "phim" },
] as const satisfies readonly { key: string; label: string; part: PartKey }[];

export type ComponentKey = (typeof COMPONENTS)[number]["key"];

export type LessonRow = {
  courseSlug: string;
  moduleTitle: string;
  moduleOrder: number;
  lessonId: string;
  lessonTitle: string;
  lessonOrder: number;
  has: Record<ComponentKey, boolean>;
};

export type CourseBook = { n: number; label: string; lessons: LessonRow[] };

function bookOf(course: CourseKey, r: LessonRow): { n: number; label: string; volume: number } | null {
  if (course === "english-idioms" || course === "vietnamese-idioms") {
    if (r.courseSlug !== course) return null;
    const m = r.moduleTitle.match(/^Book (\d+)\b/i);
    return m ? { n: Number(m[1]), label: `Book ${m[1]}`, volume: 0 } : null;
  }
  if (course === "hsk") {
    const m = r.courseSlug.match(/^hsk-([1-9])-(?:goc|quyen-(\d+))$/);
    return m ? { n: Number(m[1]), label: `HSK ${m[1]}`, volume: Number(m[2] ?? 0) } : null;
  }
  const m = r.courseSlug.match(/^tieng-anh-(\d+)-tap-(\d+)$/);
  return m ? { n: Number(m[1]) * 10 + Number(m[2]), label: `Lớp ${m[1]} · Tập ${m[2]}`, volume: 0 } : null;
}

export function buildCourseBooks(course: CourseKey, rows: LessonRow[]): CourseBook[] {
  const byN = new Map<number, { label: string; items: { volume: number; row: LessonRow }[] }>();
  for (const row of rows) {
    const b = bookOf(course, row);
    if (!b) continue;
    const e = byN.get(b.n) ?? { label: b.label, items: [] };
    e.items.push({ volume: b.volume, row });
    byN.set(b.n, e);
  }
  return [...byN.entries()]
    .sort(([a], [b]) => a - b)
    .map(([n, e]) => {
      // cấp HSK đã tách thành các quyển: khoá gốc chỉ còn bản ẩn một phần, đếm cả hai là đếm đôi
      const split = e.items.some((i) => i.volume > 0);
      const lessons = e.items
        .filter((i) => !split || i.volume > 0)
        .sort((a, b) => a.volume - b.volume || a.row.moduleOrder - b.row.moduleOrder || a.row.lessonOrder - b.row.lessonOrder)
        .map((i) => i.row);
      return { n, label: e.label, lessons };
    });
}

export type LessonState = "done" | "todo" | "na";

/** Bài chỉ có bài tập là bài kiểm tra: không tính là thiếu bài đọc, tranh hay phim. */
export function lessonStates(r: LessonRow): Record<ComponentKey, LessonState> {
  const testOnly = r.has.baitap && !r.has.chu && !r.has.tu && !r.has.phim;
  return Object.fromEntries(COMPONENTS.map((c) => [c.key, r.has[c.key] ? "done" : testOnly ? "na" : "todo"])) as Record<ComponentKey, LessonState>;
}

/** Một bước đo được. `scale` < 1 khi số đếm chỉ nói về phần giáo trình đã có trên web. */
export type Step = { key: string; part: PartKey; label: string; done: number | null; total: number | null; unit: string; note?: string; scale?: number };

export function countBook(lessons: LessonRow[]): Record<ComponentKey, { done: number; total: number }> {
  const out = Object.fromEntries(COMPONENTS.map((c) => [c.key, { done: 0, total: 0 }])) as Record<ComponentKey, { done: number; total: number }>;
  for (const l of lessons) {
    const s = lessonStates(l);
    for (const c of COMPONENTS) {
      if (s[c.key] === "na") continue;
      out[c.key].total++;
      if (s[c.key] === "done") out[c.key].done++;
    }
  }
  return out;
}

/** Các bước đếm được từ bài học: mỗi thành phần một bước, thêm bước sách lật (số Book đã có sách). */
export function stepsFromBooks(books: CourseBook[], flipbooks: number, plannedBooks: number | undefined): Step[] {
  const planned = Math.max(plannedBooks ?? 0, books.length);
  const scale = planned ? books.length / planned : 0;
  const counts = countBook(books.flatMap((b) => b.lessons));
  const steps: Step[] = COMPONENTS.map((c) => ({
    key: c.key,
    part: c.part,
    label: c.label,
    done: counts[c.key].done,
    total: counts[c.key].total,
    unit: "bài",
    scale,
  }));
  steps.push({ key: "kem-sach", part: "kem", label: "Sách lật", done: flipbooks, total: planned, unit: "Book" });
  return steps;
}

/** Bước của trang English Idioms (`d/index.json` → `flow`, dựng bởi scripts/content/english-idioms/xem/build_xem.py). */
const IDIOM_FLOW: Record<string, [PartKey, string]> = {
  idioms: ["chu", "Chọn thành ngữ"],
  script: ["chu", "Kịch bản"],
  web: ["chu", "Bài trên web"],
  ipa: ["chu", "Phiên âm, mẹo nhớ"],
  audio: ["chu", "Tiếng đọc"],
  pictures: ["tranh", "Tranh mực"],
  portraits: ["tranh", "Chân dung"],
  live: ["tranh", "Chân dung cử động"],
  frames: ["phim", "Ảnh 4 cảnh"],
  clips: ["phim", "Clip"],
  publish: ["phim", "Phim trên bài web"],
  flipbook: ["kem", "Sách lật"],
  song: ["kem", "Bài hát"],
  shorts: ["kem", "Video dọc"],
  cards: ["kem", "Flashcard"],
  ar: ["kem", "AR"],
};

export type FlowItem = { k: string; done: number | null; total: number | null; unit: string; note?: string };

export function stepsFromFlow(flow: FlowItem[]): Step[] {
  return flow.flatMap((x) => {
    const def = IDIOM_FLOW[x.k];
    return def ? [{ key: x.k, part: def[0], label: def[1], done: x.done, total: x.total, unit: x.unit, note: x.note }] : [];
  });
}

const isStep = (s: Step | null | undefined): s is Step =>
  !!s &&
  typeof s.key === "string" &&
  typeof s.label === "string" &&
  PARTS.some((p) => p.key === s.part) &&
  (s.done === null || Number.isFinite(s.done)) &&
  (s.total === null || Number.isFinite(s.total));

/** Số máy báo lên thay bước cùng khoá, bước mới thì thêm vào. */
export function mergeSteps(base: Step[], pushed: Step[]): Step[] {
  const out = new Map(base.map((s) => [s.key, s]));
  for (const s of pushed) if (isStep(s)) out.set(s.key, { ...s, unit: s.unit ?? "" });
  return [...out.values()];
}

export type Overall = { pct: number | null; parts: { key: PartKey; name: string; weight: number; p: number | null; steps: Step[] }[] };

/** Mỗi phần = trung bình các bước trong phần; tổng = theo tỷ trọng. Thiếu số liệu cả một phần thì không đưa số tổng, không đoán. */
export function overall(steps: Step[]): Overall {
  const parts = PARTS.map((part) => {
    const own = steps.filter((s) => s.part === part.key);
    const got = own.filter((s) => s.total && s.done != null).map((s) => Math.min(1, s.done! / s.total!) * (s.scale ?? 1));
    return { ...part, steps: own, p: got.length ? got.reduce((a, b) => a + b, 0) / got.length : null };
  });
  const pct = parts.some((x) => x.p == null) ? null : Math.round(parts.reduce((s, x) => s + x.weight * x.p!, 0));
  return { pct, parts };
}
