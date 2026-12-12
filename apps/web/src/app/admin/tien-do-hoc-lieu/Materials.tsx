import { COMPONENTS, countBook, lessonStates, type CourseBook, type Overall } from "@/lib/courseMaterials";
import { ranges } from "@/lib/contentProgress";
import { Dot } from "./Pipeline";
import { RunButton } from "./RunButton";
import type { CourseSummary, Word } from "./loadMaterials";

export type View = "tong" | "bai" | "muc";

function Bar({ pct, thin = false }: { pct: number; thin?: boolean }) {
  return (
    <div className={`${thin ? "h-1" : "h-2"} w-full overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]`}>
      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

const tab = (on: boolean) => `rounded-lg border px-3 py-1.5 ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : "border-token"}`;

export function CoursePicker({ courses, selected, view, active }: { courses: CourseSummary[]; selected: string; view: View; active: string[] }) {
  return (
    <nav aria-label="Chọn giáo trình" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {courses.map((c) => {
        const on = c.key === selected;
        const working = active.includes(c.key);
        return (
          <div key={c.key} className={`flex flex-col rounded-lg border ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : "border-token"}`}>
            <a href={`?khoa=${c.key}${view === "tong" ? "" : `&xem=${view}`}`} aria-current={on ? "page" : undefined} className="block flex-1 px-3 pb-1 pt-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{c.title}</span>
                <span className="text-base font-semibold tabular-nums">{c.overall.pct == null ? "—" : `${c.overall.pct}%`}</span>
              </div>
              <div className="mt-1">
                <Bar pct={c.overall.pct ?? 0} thin />
              </div>
            </a>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 pb-1.5">
              <span className="text-caption whitespace-nowrap">
                {c.books.length}
                {c.profile.plannedBooks ? `/${c.profile.plannedBooks}` : ""} Book
              </span>
              {working && <span className="whitespace-nowrap rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white">Đang chạy</span>}
              <RunButton course={c.key} title={c.title} running={working} />
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export function ViewTabs({ course: c, view, trailing }: { course: CourseSummary; view: View; trailing?: React.ReactNode }) {
  const course = c.key;
  const unit = c.profile.unit ?? "mục";
  // English Idioms có trang riêng cho từng thành ngữ (tệp tĩnh), thay cho bảng từng bài; giáo trình khác dùng trang chung đọc từ bài học.
  const items: [View, string][] = c.profile.browser
    ? [
        ["tong", "Tổng tiến độ"],
        ["bai", `Mỗi ${unit} có gì`],
      ]
    : [
        ["tong", "Tổng tiến độ"],
        ["muc", `Mỗi ${unit} có gì`],
        ["bai", "Mỗi bài có gì"],
      ];
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      {items.map(([v, label]) => (
        <a key={v} href={`?khoa=${course}${v === "tong" ? "" : `&xem=${v}`}`} aria-current={v === view ? "page" : undefined} className={`${tab(v === view)} font-medium`}>
          {label}
        </a>
      ))}
      {trailing && <span className="ml-auto self-center">{trailing}</span>}
    </div>
  );
}

export function OverallBox({ title, overall }: { title: string; overall: Overall }) {
  return (
    <section className="rounded-lg border border-token p-4" aria-label="Tổng tiến độ">
      <p className="mb-1">
        <span className="text-h1 tabular-nums">{overall.pct == null ? "—" : `${overall.pct}%`}</span>{" "}
        {overall.pct == null ? `chưa đủ số liệu để tính cho cả giáo trình ${title}` : `toàn giáo trình ${title} đã xong`}
      </p>
      <Bar pct={overall.pct ?? 0} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {overall.parts.map((part) => {
          const pct = part.p == null ? null : Math.round(100 * part.p);
          return (
            <div key={part.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span>{part.name}</span>
                <span className="font-semibold tabular-nums">{pct == null ? "chưa đo" : `${pct}%`}</span>
              </div>
              <Bar pct={pct ?? 0} />
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-caption">
        Cách tính: mỗi phần là trung bình các bước đo được trong phần; tổng tính theo {overall.parts.map((p) => `${p.name.toLowerCase()} ${p.weight}%`).join(", ")}. Book chưa
        có trên web và món chưa có tính là chưa làm.
      </p>
    </section>
  );
}

/** Mỗi Book một hàng: bao nhiêu bài đã có từng thứ. */
export function BooksTable({ course }: { course: CourseSummary }) {
  const planned = course.profile.plannedBooks ?? 0;
  const have = new Set(course.books.map((b) => b.n));
  const missing = Array.from({ length: planned }, (_, i) => i + 1).filter((n) => !have.has(n));
  if (!course.books.length) return <div className="banner-info">Giáo trình này chưa có bài nào trên web này.</div>;
  return (
    <section className="space-y-2" aria-labelledby="tren-web">
      <h2 id="tren-web" className="text-h2">
        Đã có trên web
      </h2>
      <p className="text-caption">Số bài đã có từng thứ, đếm thẳng từ bài học. Bấm tên Book để xem từng bài.</p>
      <div className="overflow-x-auto rounded-lg border border-token">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-caption">
            <tr className="border-b border-token">
              <th className="px-3 py-2 font-normal">Book</th>
              <th className="px-2 py-2 text-right font-normal">Số bài</th>
              {COMPONENTS.map((c) => (
                <th key={c.key} className="px-2 py-2 text-center font-normal">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {course.books.map((b) => {
              const counts = countBook(b.lessons);
              return (
                <tr key={b.n} className="border-b border-token">
                  <td className="whitespace-nowrap px-3 py-1.5 font-medium">
                    <a href={`?khoa=${course.key}&xem=muc&b=${b.n}`} className="link">
                      {b.label}
                    </a>
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{b.lessons.length}</td>
                  {COMPONENTS.map((c) => {
                    const { done, total } = counts[c.key];
                    const cls = done === total ? "text-emerald-700 dark:text-emerald-300" : done === 0 ? "text-red-700 dark:text-red-300" : "text-amber-800 dark:text-amber-300";
                    return (
                      <td key={c.key} className={`px-2 py-1.5 text-center text-xs tabular-nums ${total ? cls : "text-muted"}`}>
                        {total ? `${done}/${total}` : "—"}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {missing.length > 0 && (
              <tr className="text-muted">
                <td className="whitespace-nowrap px-3 py-1.5">Book {ranges(missing)}</td>
                <td colSpan={COMPONENTS.length + 1} className="px-2 py-1.5 text-xs">
                  chưa có bài trên web ({missing.length} Book)
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Words({ words }: { words: Word[] }) {
  const gap = (text: string) => <span className="text-red-700 dark:text-red-300">{text}</span>;
  return (
    <details className="mt-1 font-normal">
      <summary className="cursor-pointer text-caption">{words.length} từ, thành ngữ</summary>
      <ul className="mt-1 divide-y divide-[rgb(var(--border))] text-xs">
        {words.map((w, i) => (
          <li key={`${w.term}-${i}`} className="py-1.5">
            <span className="font-semibold">{w.term}</span>
            {w.reading && <span className="ml-1.5 text-muted">{w.reading}</span>}
            <span className="ml-1.5">{w.meaning?.trim() || gap("chưa có nghĩa")}</span>
            <div className="text-muted">{w.example?.trim() || gap("chưa có ví dụ")}</div>
            {w.audioUrl ? (
              <a href={w.audioUrl} className="link" target="_blank" rel="noopener">
                Nghe
              </a>
            ) : (
              gap("chưa có tiếng đọc")
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Một Book: mỗi bài một hàng, mỗi thứ một cột; mở bài ra thấy từng từ/thành ngữ. */
export function LessonMatrix({ course, book, words }: { course: CourseSummary; book: CourseBook; words: Map<string, Word[]> }) {
  return (
    <section className="space-y-3">
      <nav aria-label="Chọn Book" className="flex flex-wrap gap-1.5 text-sm">
        {course.books.map((b) => (
          <a key={b.n} href={`?khoa=${course.key}&xem=bai&b=${b.n}`} aria-current={b.n === book.n ? "page" : undefined} className={tab(b.n === book.n)}>
            {b.label}
          </a>
        ))}
      </nav>
      <p className="text-caption">
        <Dot s="done" /> có &nbsp; <Dot s="todo" /> chưa có &nbsp; <Dot s="na" /> bài kiểm tra, không cần. Bấm tên bài để mở bài.
      </p>
      <div className="overflow-x-auto rounded-lg border border-token">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-caption">
            <tr className="border-b border-token">
              <th className="px-3 py-2 font-normal">{book.label}</th>
              {COMPONENTS.map((c) => (
                <th key={c.key} className="w-20 px-1.5 py-2 text-center font-normal">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {book.lessons.flatMap((l, i) => {
              const states = lessonStates(l);
              const prev = book.lessons[i - 1];
              const heading = !prev || prev.moduleTitle !== l.moduleTitle || prev.courseSlug !== l.courseSlug;
              const list = words.get(l.lessonId);
              return [
                heading && (
                  <tr key={`m-${l.lessonId}`} className="border-b border-token bg-[rgb(var(--surface-muted))]">
                    <th colSpan={COMPONENTS.length + 1} className="px-3 py-1.5 text-left text-xs font-semibold">
                      {l.moduleTitle}
                    </th>
                  </tr>
                ),
                <tr key={l.lessonId} className="border-b border-token align-top">
                  <td className="px-3 py-1.5">
                    <a href={`/learn/${l.courseSlug}/lessons/${l.lessonId}`} className="link" target="_blank" rel="noopener">
                      {l.lessonTitle}
                    </a>
                    {list && list.length > 0 && <Words words={list} />}
                  </td>
                  {COMPONENTS.map((c) => (
                    <td key={c.key} className="px-1.5 py-1.5 text-center">
                      <Dot s={states[c.key]} title={`${l.lessonTitle} · ${c.label}`} size="h-4 w-4" />
                    </td>
                  ))}
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Trang xem từng mục mà giáo trình có sẵn (English Idioms: kịch bản, ảnh cảnh, clip, tranh, góp ý). */
export function browserSrc(course: CourseSummary, book?: number) {
  return `${course.profile.browser}${book ? `#b=${book}` : ""}`;
}

export function ItemBrowser({ course, book }: { course: CourseSummary; book?: number }) {
  const unit = course.profile.unit ?? "mục";
  return <iframe src={browserSrc(course, book)} title={`Mỗi ${unit} có gì`} className="w-full rounded-lg border border-token bg-white" style={{ height: "calc(100vh - 12rem)", minHeight: "32rem" }} />;
}
