/**
 * Mỗi giáo trình khai bằng dữ liệu: gồm những khoá nào, chia Book ra sao, bước nào khác khuôn chung.
 * Trang Học liệu không viết riêng cho giáo trình nào (thầy Lâm 11/12/2026: «tổng quát hoá nó lên, đều là Courses mà»).
 *
 * Khuôn chung (`STANDARD_STEPS`) lấy từ English Idioms: «English Idioms có cái gì là các khoá khác cũng phải có».
 *
 * Thêm giáo trình mới, không cần viết mã: thêm một dòng `SiteSetting` khoá `course-materials:<mã>`, giá trị JSON kiểu `Profile`,
 * tối thiểu `{"title": "Tên", "courses": "^slug-cua-khoa$"}`. Dòng trùng mã với giáo trình có sẵn thì ghi đè từng trường.
 * Xem docs/van-hanh/tien-do-hoc-lieu.md.
 */

import type { Cell } from "./courseItems";

export type PartKey = "chu" | "tranh" | "phim" | "kem";
export type ComponentKey = "chu" | "tu" | "am" | "baitap" | "tranh" | "phim";

/** Lấy số của một bước ở đâu. */
export type Measure =
  /** đếm số bài đã có thứ này, thẳng từ database */
  | { db: ComponentKey }
  /** số Book đã có sách lật trên web */
  | { flipbook: true }
  /** giáo trình đã có trang giới thiệu chưa (`landing`) */
  | { landing: true }
  /** dòng trong `progress` mà máy làm học liệu báo, tìm theo tên */
  | { reported: string }
  /** có thể đã làm nhưng chưa đo được: không tính vào phần trăm */
  | "unknown"
  /** chưa có: tính là 0 */
  | "none";

export type StepDef = {
  key: string;
  label: string;
  part: PartKey;
  /** các bước phải xong trước */
  needs: string[];
  measure: Measure;
  /** false = chỉ hiện, không tính vào phần trăm */
  counted?: boolean;
};

export const STANDARD_STEPS: StepDef[] = [
  { key: "idioms", label: "Danh sách mục học", part: "chu", needs: [], measure: { db: "tu" } },
  { key: "script", label: "Kịch bản phim", part: "chu", needs: ["idioms"], measure: "unknown" },
  { key: "web", label: "Bài trên web", part: "chu", needs: ["idioms"], measure: { db: "chu" } },
  { key: "audio", label: "Tiếng đọc", part: "chu", needs: ["web"], measure: { db: "am" } },
  { key: "ipa", label: "Phiên âm, mẹo nhớ", part: "chu", needs: ["web"], measure: "unknown" },
  { key: "exercises", label: "Bài tập", part: "chu", needs: ["web"], measure: { db: "baitap" } },
  { key: "pictures", label: "Tranh minh hoạ", part: "tranh", needs: ["web"], measure: { db: "tranh" } },
  { key: "portraits", label: "Chân dung nhân vật", part: "tranh", needs: ["script"], measure: "unknown" },
  { key: "live", label: "Chân dung cử động", part: "tranh", needs: ["portraits"], measure: "none" },
  { key: "frames", label: "Ảnh cảnh phim", part: "phim", needs: ["script", "portraits"], measure: "unknown" },
  { key: "clips", label: "Quay clip", part: "phim", needs: ["frames"], measure: "unknown" },
  { key: "assemble", label: "Ráp phim", part: "phim", needs: ["clips"], measure: "unknown" },
  { key: "publish", label: "Phim, video trên bài", part: "phim", needs: ["assemble", "web"], measure: { db: "phim" } },
  { key: "song", label: "Bài hát", part: "kem", needs: ["web"], measure: "none" },
  { key: "shorts", label: "Video dọc", part: "kem", needs: ["clips"], measure: "none" },
  { key: "cards", label: "Flashcard in", part: "kem", needs: ["pictures"], measure: "none" },
  { key: "ar", label: "AR", part: "kem", needs: ["pictures"], measure: "none" },
  { key: "models3d", label: "Nhân vật, nhà 3D", part: "kem", needs: ["portraits"], measure: "none" },
  { key: "flipbook", label: "Sách lật và PDF", part: "kem", needs: ["pictures", "audio", "publish"], measure: { flipbook: true } },
  { key: "landing", label: "Trang giới thiệu", part: "kem", needs: ["web"], measure: { landing: true }, counted: false },
];

export type BookRule = {
  /** tìm số Book trong tên chủ đề (module) hay trong slug khoá */
  in: "module" | "slug";
  match: string;
  /** `$1`, `$2` là nhóm bắt được của `match` */
  number: string;
  label: string;
  /** số quyển, khi một Book tách thành nhiều khoá; khoá không có số quyển bị bỏ nếu đã có quyển */
  volume?: string;
};

export type StepOverride = Partial<Pick<StepDef, "label" | "needs" | "measure" | "counted" | "part">> & { skip?: boolean };

export type Profile = {
  key: string;
  title: string;
  /** biểu thức chính quy trên slug các khoá thuộc giáo trình */
  courses: string;
  /** không đặt: mỗi khoá là một Book */
  book?: BookRule;
  plannedBooks?: number;
  /** tên một mục học: «thành ngữ», «từ» */
  unit?: string;
  /** địa chỉ trang giới thiệu */
  landing?: string;
  /** sách chứa `d/index.json` có số đo chi tiết (English Idioms) */
  flow?: string;
  /** đếm tranh, tiếng đọc, IPA của từng thành ngữ thẳng trong database (bài có mục «muc-N-» và «Examples»), đè số cũ trong `flow` */
  liveParts?: boolean;
  /** máy báo về mà không nói đang làm bước nào: tên máy → các bước nó phụ trách */
  machines?: Record<string, string[]>;
  steps?: Record<string, StepOverride>;
  /** ô khai thẳng trong bảng chọn việc, khi không đo được hoặc không áp dụng (xem courseItems.ts) */
  items?: Record<string, Cell>;
  /** các món đã có máy tự làm */
  auto?: string[];
  /** các món được tích sẵn khi admin chưa chọn gì; không đặt là chưa tích món nào */
  plan?: string[];
};

/** Các món English Idioms đang có máy chạy theo lời thầy Lâm dặn trước khi có bảng tích. */
const IDIOM_MACHINES = ["audio", "pictures", "portraits", "film", "live", "song", "shorts", "cards", "flipbook"];

const MODULE_BOOKS: BookRule = { in: "module", match: "^Book ([0-9]+)\\b", number: "$1", label: "Book $1" };

export const DEFAULT_PROFILES: Profile[] = [
  {
    key: "hsk",
    title: "HSK",
    courses: "^hsk-[1-9]-(goc|quyen-[0-9]+)$",
    book: { in: "slug", match: "^hsk-([1-9])-(?:goc|quyen-([0-9]+))$", number: "$1", label: "HSK $1", volume: "$2" },
    plannedBooks: 9,
    unit: "từ",
    landing: "/hsk",
    steps: { idioms: { label: "Từ vựng theo đề cương" }, script: { label: "Kịch bản bài khoá" } },
    items: {
      portraits: { have: "yes" },
      writing: { have: "yes" },
      // bảng từ có sẵn nhưng core-feedback chỉ bật chấm câu cho khoá có language "en"; khoá HSK là "zh"
      sentence: { have: "no", note: "mới chạy cho khoá tiếng Anh" },
      flipbook: { have: "part", note: "1 quyển mẫu (HSK 1)" },
      poster: { have: "part", note: "ảnh chia sẻ link, bìa 7/14 khoá" },
    },
    // tranh từ vựng: scripts/content/hsk-word-pictures/ve_tu.py (cron trên 224)
    auto: ["pictures"],
  },
  {
    key: "english-global",
    title: "English Global",
    courses: "^tieng-anh-[0-9]+-tap-[0-9]+$",
    book: { in: "slug", match: "^tieng-anh-([0-9]+)-tap-([0-9]+)$", number: "$1$2", label: "Lớp $1 · Tập $2" },
    unit: "từ",
    steps: { idioms: { label: "Từ vựng theo sách" } },
    items: { portraits: { have: "no" } },
    // máy thẻ từ vựng: scripts/content/tieng-anh-6/the/make_media.py
    auto: ["pictures", "audio"],
  },
  {
    key: "english-idioms",
    title: "English Idioms",
    courses: "^english-idioms$",
    book: MODULE_BOOKS,
    plannedBooks: 35,
    unit: "thành ngữ",
    landing: "/english-idioms",
    flow: "english-idioms-xem",
    liveParts: true,
    machines: {
      "idiom-books-film": ["portraits", "frames", "live"],
      "idiom-film": ["clips"],
      "idiom-build": ["assemble"],
      "idiom-video-en": ["publish"],
    },
    steps: { idioms: { label: "Chọn thành ngữ" }, pictures: { label: "Tranh mực" }, exercises: { counted: false } },
    items: {
      ipa: { have: "yes" },
      speaking: { have: "part", note: "Book 1, 5 Lesson" },
      dub: { have: "part", note: "1 phim" },
      ar: { have: "part", note: "Book 1" },
      models3d: { have: "part", note: "vài mô hình thử" },
      poster: { have: "part", note: "bìa sách Book 1, ảnh chia sẻ link" },
    },
    auto: IDIOM_MACHINES,
    plan: IDIOM_MACHINES,
  },
  {
    key: "vietnamese-idioms",
    title: "Vietnamese Idioms",
    courses: "^vietnamese-idioms$",
    book: MODULE_BOOKS,
    plannedBooks: 12,
    unit: "thành ngữ",
    landing: "/vietnamese-idioms",
    items: {
      ipa: { have: "na" },
      flipbook: { have: "part", note: "Book 1 dựng xong, chưa lên web" },
      poster: { have: "part", note: "ảnh bìa, ảnh chia sẻ link" },
    },
    steps: {
      idioms: { label: "Chọn thành ngữ" },
      script: { measure: { reported: "kịch bản phim" } },
      portraits: { measure: { reported: "chân dung nhân vật" } },
      frames: { measure: { reported: "khung hình" } },
      // phim bản Việt dựng thẳng từ khung hình, không quay clip
      clips: { skip: true },
      assemble: { label: "Dựng phim từ khung hình", measure: { reported: "Phim dựng" } },
      song: { measure: { reported: "Bài hát" } },
      models3d: { measure: { reported: "Mô hình 3D" } },
      flipbook: { measure: { reported: "Sách lật Book" } },
    },
  },
];

const isRegex = (s: unknown): s is string => {
  if (typeof s !== "string" || !s) return false;
  try {
    new RegExp(s);
    return true;
  } catch {
    return false;
  }
};

/** Gộp giáo trình có sẵn với các dòng khai thêm trong database. Dòng khai sai bị bỏ qua, không làm sập trang. */
export function mergeProfiles(settings: { key: string; value: string }[]): Profile[] {
  const out = new Map(DEFAULT_PROFILES.map((p) => [p.key, p]));
  for (const row of settings) {
    const key = row.key.replace(/^course-materials:/, "");
    if (!/^[a-z0-9-]{1,64}$/.test(key)) continue;
    let v: Partial<Profile>;
    try {
      v = JSON.parse(row.value) as Partial<Profile>;
    } catch {
      continue;
    }
    if (!v || typeof v !== "object") continue;
    const base = out.get(key);
    const next = { ...base, ...v, key, steps: { ...base?.steps, ...v.steps } } as Profile;
    if (typeof next.title !== "string" || !isRegex(next.courses) || (next.book && !isRegex(next.book.match))) continue;
    out.set(key, next);
  }
  return [...out.values()];
}

/** Giáo trình của một khoá. Khoá chưa khai (kể cả khoá tạo sau này) tự là một giáo trình: cùng khuôn, chỉ khác tên (thầy Lâm 12/12/2026). */
export function profileForCourse(profiles: Profile[], course: { slug: string; title: string }): Profile {
  const own = profiles.find((p) => new RegExp(p.courses).test(course.slug));
  return own ?? { key: course.slug, title: course.title, courses: `^${course.slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$` };
}

/** Các bước của một giáo trình: khuôn chung, sửa theo khai báo. Bước bị bỏ thì bước sau nối thẳng vào bước trước nó. */
export function stepsOf(profile: Profile): StepDef[] {
  const over = profile.steps ?? {};
  const all: StepDef[] = STANDARD_STEPS.map((s) => ({ ...s, ...over[s.key] }));
  const byKey = new Map(all.map((s) => [s.key, s]));
  const skipped = (k: string) => !!over[k]?.skip;
  const resolve = (needs: string[], seen: Set<string>): string[] =>
    needs.flatMap((k) => {
      if (!byKey.has(k) || seen.has(k)) return [];
      seen.add(k);
      return skipped(k) ? resolve(byKey.get(k)!.needs, seen) : [k];
    });
  return all.filter((s) => !skipped(s.key)).map((s) => ({ ...s, needs: resolve(s.needs, new Set([s.key])) }));
}
