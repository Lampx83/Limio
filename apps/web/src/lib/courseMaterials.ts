/**
 * Học liệu của mọi giáo trình trên một khuôn chung (thầy Lâm 11/12/2026, khuôn lấy từ English Idioms):
 * quy trình sinh, bước nào cần bước nào, mỗi bước đã xong / đang làm / đang chờ / lỗi, làm đến đâu, đang làm đúng món nào.
 *
 * Giáo trình khai ở `courseProfiles.ts`. Số liệu đếm thẳng từ bài học trong database; thứ không nằm trong bài
 * thì máy làm học liệu báo lên (xem docs/van-hanh/tien-do-hoc-lieu.md). Hàm ở đây thuần, không gọi DB.
 */
import { stepsOf, type ComponentKey, type PartKey, type Profile } from "./courseProfiles";

export type { ComponentKey, PartKey, Profile };

/** Tỷ trọng là ước lượng công sức (phim tốn máy nhất), cộng lại bằng 100 và hiện trên trang. */
export const PARTS: { key: PartKey; name: string; weight: number }[] = [
  { key: "chu", name: "Chữ và bài học", weight: 15 },
  { key: "tranh", name: "Tranh", weight: 15 },
  { key: "phim", name: "Phim và video", weight: 50 },
  { key: "kem", name: "Sách và sản phẩm kèm", weight: 20 },
];

/** Cột của bảng «mỗi bài có gì». */
export const COMPONENTS: { key: ComponentKey; label: string }[] = [
  { key: "chu", label: "Bài đọc" },
  { key: "tu", label: "Từ, thành ngữ" },
  { key: "am", label: "Tiếng đọc" },
  { key: "baitap", label: "Bài tập" },
  { key: "tranh", label: "Tranh" },
  { key: "phim", label: "Video" },
];

export type LessonRow = {
  courseSlug: string;
  courseTitle?: string;
  moduleTitle: string;
  moduleOrder: number;
  lessonId: string;
  lessonTitle: string;
  lessonOrder: number;
  has: Record<ComponentKey, boolean> & Partial<Record<"dethi" | "phienam" | "nguongoc", boolean>>;
};

export type CourseBook = { n: number; label: string; lessons: LessonRow[] };

/** Gom các bài thuộc giáo trình thành Book, theo luật đã khai. */
export function buildCourseBooks(profile: Profile, rows: LessonRow[]): CourseBook[] {
  const slug = new RegExp(profile.courses);
  const own = rows.filter((r) => slug.test(r.courseSlug));
  const slugs = [...new Set(own.map((r) => r.courseSlug))].sort();
  const rule = profile.book;
  const match = rule ? new RegExp(rule.match, "i") : null;
  const byN = new Map<number, { label: string; items: { volume: number; row: LessonRow }[] }>();
  for (const row of own) {
    let n: number;
    let label: string;
    let volume = 0;
    if (rule && match) {
      const m = (rule.in === "slug" ? row.courseSlug : row.moduleTitle).match(match);
      if (!m) continue;
      const fill = (t: string) => t.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? "");
      n = Number(fill(rule.number));
      label = fill(rule.label);
      volume = rule.volume ? Number(fill(rule.volume)) || 0 : 0;
    } else {
      n = slugs.indexOf(row.courseSlug) + 1;
      label = row.courseTitle ?? row.courseSlug;
    }
    const e = byN.get(n) ?? { label, items: [] };
    e.items.push({ volume, row });
    byN.set(n, e);
  }
  return [...byN.entries()]
    .sort(([a], [b]) => a - b)
    .map(([n, e]) => {
      // Book đã tách thành các quyển: khoá gốc chỉ còn bản ẩn một phần, đếm cả hai là đếm đôi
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

/** Một bước đo được. `scale` < 1 khi số đếm chỉ nói về phần giáo trình đã có trên web. */
export type Step = {
  key: string;
  part: PartKey;
  label: string;
  needs: string[];
  done: number | null;
  total: number | null;
  unit: string;
  note?: string;
  scale?: number;
  counted?: boolean;
};

/** Số của trang English Idioms (`d/index.json` → `flow`, dựng bởi scripts/content/english-idioms/xem/build_xem.py). */
export type FlowItem = { k: string; done: number | null; total: number | null; unit: string; note?: string };

/** Máy báo tiến độ (một phần của `Project` ở contentProgress.ts). */
export type Report = {
  updatedAt: string;
  progress?: { label: string; done: number; total: number }[];
  steps?: (Partial<Step> & { key: string; state?: string; items?: string[] })[];
  workers?: { name: string; state: string; last?: string; /** lần cuối máy ghi nhật ký (ISO) */ at?: string; /** loại việc thợ đang làm (portraits, frames, clips), máy 232 đọc từ nhật ký */ doing?: string[]; steps?: Record<string, Partial<Live>> }[];
};

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export type Sources = { books: CourseBook[]; flipbooks: number; flow?: FlowItem[] | null; reports: Report[] };

/** Số phần «thành ngữ» trên bài web đếm thẳng trong database (xem loadIdiomPartCounts). */
export type PartCounts = { parts: number; pictures: number; audio: number; ipa: number };

/**
 * Bản dựng sẵn (`d/index.json`) đếm trên bản xuất database do người chạy tay, nên có thể cũ nhiều ngày (17/12/2026: ghi 1001/1050 tranh
 * khi database đã đủ). Tranh, tiếng đọc, IPA và số bài trên web đếm được ngay trong database nên lấy số đó; tử và mẫu cùng một danh sách.
 */
export function withLiveCounts(flow: FlowItem[] | null, c: PartCounts | null): FlowItem[] | null {
  if (!flow || !c) return flow;
  const note = "đếm thẳng trong database lúc mở trang";
  const part = (done: number) => ({ done: Math.min(done, c.parts), total: c.parts, note });
  return flow.map((f) => {
    if (f.k === "web") return { ...f, done: c.parts, note };
    if (f.k === "pictures") return { ...f, ...part(c.pictures) };
    if (f.k === "audio") return { ...f, ...part(c.audio) };
    if (f.k === "ipa") return { ...f, ...part(c.ipa) };
    return f;
  });
}

/** Số liệu từng bước của một giáo trình, gộp từ database, trang chi tiết và các máy báo. */
export function buildSteps(profile: Profile, { books, flipbooks, flow, reports }: Sources): Step[] {
  const planned = Math.max(profile.plannedBooks ?? 0, books.length);
  const scale = planned ? books.length / planned : 0;
  const counts = countBook(books.flatMap((b) => b.lessons));
  const fromFlow = new Map((flow ?? []).map((x) => [x.k, x]));
  const reported = reports.flatMap((r) => r.progress ?? []);

  const steps: Step[] = stepsOf(profile).map((def) => {
    const base = { key: def.key, part: def.part, label: def.label, needs: def.needs, counted: def.counted };
    const unknown = { ...base, done: null, total: null, unit: "" };
    const f = fromFlow.get(def.key);
    if (f && def.counted !== false) return { ...base, done: f.done, total: f.total, unit: f.unit, note: f.note };
    const m = def.measure;
    if (m === "unknown") return unknown;
    // có số chi tiết rồi mà thiếu bước này thì là chưa đo, không phải chưa có
    if (m === "none") return fromFlow.size ? unknown : { ...base, done: 0, total: planned || 1, unit: "Book" };
    if ("db" in m) {
      const c = counts[m.db];
      return { ...base, done: c.done, total: c.total, unit: "bài", scale };
    }
    if ("flipbook" in m) return { ...base, done: flipbooks, total: planned || 1, unit: "Book" };
    if ("landing" in m) return { ...base, done: profile.landing ? 1 : 0, total: 1, unit: "trang" };
    const re = new RegExp(m.reported, "i");
    const hit = reported.find((p) => re.test(p.label));
    return hit ? { ...base, done: hit.done, total: hit.total, unit: "", note: hit.label, scale } : unknown;
  });
  return mergeSteps(
    steps,
    reports.flatMap((r) => r.steps ?? []),
  );
}

/** Số máy báo lên thay bước cùng khoá, bước mới thì thêm vào. Bản ghi sai khuôn bị bỏ qua. */
export function mergeSteps(base: Step[], pushed: Report["steps"] = []): Step[] {
  const out = new Map(base.map((s) => [s.key, s]));
  for (const p of pushed) {
    if (!p || typeof p.key !== "string") continue;
    const old = out.get(p.key);
    const counted = num(p.done) && num(p.total);
    if (old) {
      if (!counted) continue;
      out.set(p.key, { ...old, done: p.done!, total: p.total!, unit: p.unit ?? old.unit, note: p.note ?? old.note, label: p.label ?? old.label, scale: undefined });
    } else if (typeof p.label === "string" && PARTS.some((x) => x.key === p.part) && (counted || p.done === null)) {
      out.set(p.key, { key: p.key, part: p.part!, label: p.label, needs: p.needs ?? [], done: p.done ?? null, total: p.total ?? null, unit: p.unit ?? "", note: p.note });
    }
  }
  return [...out.values()];
}

export type Overall = { pct: number | null; parts: { key: PartKey; name: string; weight: number; p: number | null }[] };

/** Mỗi phần = trung bình các bước đo được trong phần; tổng = theo tỷ trọng. Thiếu số liệu cả một phần thì không đưa số tổng. */
export function overall(steps: Step[]): Overall {
  const parts = PARTS.map((part) => {
    const got = steps
      .filter((s) => s.part === part.key && s.counted !== false && s.total && s.done != null)
      .map((s) => Math.min(1, s.done! / s.total!) * (s.scale ?? 1));
    return { ...part, p: got.length ? got.reduce((a, b) => a + b, 0) / got.length : null };
  });
  const pct = parts.some((x) => x.p == null) ? null : Math.round(parts.reduce((s, x) => s + x.weight * x.p!, 0));
  return { pct, parts };
}

/**
 * Trạng thái một bước. `run` đang làm, `error` lỗi, `wait` đang chờ, `paused` tạm dừng hoặc máy tắt, `auto` máy bật chờ việc,
 * `done` đã xong, `idle` làm dở mà không máy nào chạy, `none` chưa có, `unknown` chưa đo.
 */
export type Status = "done" | "run" | "error" | "wait" | "paused" | "auto" | "idle" | "none" | "unknown";
export type Live = { state: "run" | "error" | "wait" | "paused" | "auto"; label: string; items: string[]; note: string };

const RANK: Live["state"][] = ["run", "error", "wait", "paused", "auto"];
/** Máy im quá lâu thì không còn nói được nó đang làm gì. */
export const STALE_MS = 90 * 60_000;

/** «21:30 ngày 11/12», giờ Việt Nam, từ mốc thời gian ISO. */
export function viTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${get("hour")}:${get("minute")} ngày ${get("day")}/${get("month")}`;
}

/** Mỗi bước: máy đang nói gì về nó. */
export function liveStates(profile: Profile, reports: Report[], now: number): Map<string, Live> {
  const found = new Map<string, Live[]>();
  const add = (key: string, v: Partial<Live> & { state?: string }) => {
    if (!RANK.includes(v.state as Live["state"])) return;
    const state = v.state as Live["state"];
    const label = v.label || { run: "Đang làm", error: "Lỗi", wait: "Đang chờ", paused: "Tạm dừng", auto: "Máy bật, đang rảnh" }[state];
    found.set(key, [...(found.get(key) ?? []), { state, label, items: Array.isArray(v.items) ? v.items : [], note: v.note ?? "" }]);
  };
  const fresh = reports.filter((r) => now - new Date(r.updatedAt).getTime() < STALE_MS);
  for (const r of fresh) {
    for (const s of r.steps ?? []) if (s?.state) add(s.key, { state: s.state as Live["state"], items: s.items, note: s.note });
    for (const w of r.workers ?? []) for (const [key, v] of Object.entries(w.steps ?? {})) add(key, v);
  }
  const out = new Map<string, Live>();
  for (const [key, list] of found) {
    const top = list.sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state))[0]!;
    out.set(key, { ...top, items: list.filter((x) => x.state === top.state).flatMap((x) => x.items) });
  }
  // máy không nói đang làm bước nào thì suy từ việc nó đang bật hay tắt
  for (const w of fresh.flatMap((r) => r.workers ?? [])) {
    for (const key of profile.machines?.[w.name] ?? []) {
      if (out.has(key)) continue;
      if (w.state === "off") out.set(key, { state: "paused", label: "Không thấy máy báo", items: [], note: `${w.at ? `không thấy ${w.name} báo từ ${viTime(w.at)}` : `chưa thấy ${w.name} báo lần nào`}${w.last ? `; dòng cuối: ${w.last}` : ""}` });
      else if (w.state === "busy" && !w.steps && Array.isArray(w.doing)) {
        // máy nói đang làm loại việc nào thì chỉ bước đó là đang làm; bước khác của cùng máy chờ tới lượt
        if (w.doing.includes(key)) out.set(key, { state: "run", label: "Đang làm", items: [], note: w.last ?? "" });
        else out.set(key, { state: "wait", label: "Chờ tới lượt", items: [], note: "máy đang làm việc khác trước" });
      } else if (w.state === "busy" && !w.steps) out.set(key, { state: "run", label: "Đang làm", items: [], note: w.last ?? "" });
      else if (w.state === "busy") out.set(key, { state: "wait", label: "Chờ tới lượt", items: [], note: "máy đang làm việc khác trước" });
      else if (w.state === "idle" || w.state === "on") out.set(key, { state: "auto", label: w.state === "idle" ? "Máy bật, đang rảnh" : "Máy bật", items: [], note: `${w.name} đang bật${w.at ? `; nhật ký ghi lần cuối ${viTime(w.at)}` : ""}${w.last ? `; dòng cuối: ${w.last}` : ""}` });
    }
  }
  return out;
}

export type StepView = Step & {
  status: Status;
  statusLabel: string;
  items: string[];
  why: string;
  /** 1 = làm đầu tiên; bước cùng số làm song song được */
  stage: number;
  needsLabels: { label: string; ready: boolean }[];
};

const finished = (s: Step) => !!s.total && s.done != null && s.done >= s.total;

export function stepViews(steps: Step[], live: Map<string, Live>): StepView[] {
  const byKey = new Map(steps.map((s) => [s.key, s]));
  const stages = new Map<string, number>();
  const stage = (key: string, seen: Set<string>): number => {
    const known = stages.get(key);
    if (known) return known;
    if (seen.has(key)) return 1;
    seen.add(key);
    const n = 1 + Math.max(0, ...(byKey.get(key)?.needs ?? []).filter((k) => byKey.has(k)).map((k) => stage(k, seen)));
    stages.set(key, n);
    return n;
  };
  return steps.map((s) => {
    const l = live.get(s.key);
    const needsLabels = s.needs.flatMap((k) => {
      const d = byKey.get(k);
      return d ? [{ label: d.label, ready: finished(d) }] : [];
    });
    let status: Status;
    let statusLabel: string;
    // đủ số mà máy báo «đang làm»: có nêu mục cụ thể thì là đang làm lại các mục đó, không nêu thì máy làm việc khác (bước này xong)
    if (l && finished(s) && l.state === "run" && l.items.length) [status, statusLabel] = ["run", `Đủ số, đang làm lại ${l.items.length} mục`];
    else if (l && !finished(s)) [status, statusLabel] = [l.state, l.label];
    else if (finished(s)) [status, statusLabel] = ["done", "Đã xong"];
    else if (s.done == null || !s.total) [status, statusLabel] = ["unknown", "Chưa có số liệu"];
    else if (s.done === 0) [status, statusLabel] = ["none", "Chưa có"];
    else [status, statusLabel] = ["idle", "Chưa đủ"];
    return { ...s, status, statusLabel, items: status === l?.state ? l.items : [], why: status === l?.state ? l.note : "", stage: stage(s.key, new Set()), needsLabels };
  });
}
