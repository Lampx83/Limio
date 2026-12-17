import { COMPONENTS, lessonStates, type CourseBook } from "@/lib/courseMaterials";
import { coverage, hasField, type ItemField } from "@/lib/itemCoverage";
import { Dot } from "./Pipeline";
import type { CourseSummary, Word } from "./loadMaterials";

const PART_LABEL: Record<string, string> = {
  richtext: "Bài đọc",
  dialogue: "Hội thoại",
  video: "Video",
  exam_practice: "Đề luyện thi",
  quiz: "Bài kiểm tra",
  vocab_list: "Danh sách từ",
};

const href = (course: string, book: number, lesson?: string) => `?khoa=${course}&xem=muc&b=${book}${lesson ? `&l=${lesson}` : ""}`;
const pill = (on: boolean) => `rounded-lg border px-3 py-2 ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : "border-token"}`;
const GAP = <span className="text-red-700 dark:text-red-300">chưa có</span>;

function Cell({ word, field }: { word: Word; field: ItemField }) {
  const value = word[field.key]?.trim();
  if (!value) return GAP;
  if (field.kind === "audio") return <audio controls preload="none" src={value} className="h-8 w-full max-w-[14rem]" />;
  if (field.kind === "image") return <img src={value} alt={word.term ?? ""} loading="lazy" className="max-h-24 rounded border border-token" />;
  return <span>{value}</span>;
}

/** Cả Book: mỗi thứ một mục có bao nhiêu phần trăm. Thứ chưa mục nào có thì ghi «chưa có mục nào», không tô như thiếu một ít. */
function Summary({ words, unit }: { words: Word[]; unit: string }) {
  const rows = coverage(words);
  return (
    <div className="rounded-lg border border-token p-3">
      <p className="text-sm font-semibold">
        Cả Book này có {words.length} {unit}
      </p>
      <ul className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ field, have, total, used }) => (
          <li key={field.key} className="flex items-baseline justify-between gap-2">
            <span>{field.label}</span>
            {used ? (
              <span className={`tabular-nums ${have === total ? "text-emerald-700 dark:text-emerald-300" : "text-amber-800 dark:text-amber-300"}`}>
                {have}/{total}
              </span>
            ) : (
              <span className="text-red-700 dark:text-red-300">chưa có mục nào</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Trang «Mỗi từ/thành ngữ có gì» cho mọi giáo trình, cùng một khuôn (thầy Lâm 12/12/2026): chọn Book, chọn bài, mỗi mục một thẻ
 * ghi nó đã có nghĩa, ví dụ, tiếng đọc, hình chưa; thứ dùng chung cả bài (bài đọc, hội thoại, video, bài tập) ghi riêng.
 * Đọc thẳng từ bài học trên web, nên giáo trình nào ít mục thì thấy ngay là thiếu.
 */
export function ItemExplorer({
  course,
  book,
  words,
  lessonId,
  parts,
}: {
  course: Pick<CourseSummary, "key" | "profile" | "books">;
  book: CourseBook;
  words: Map<string, Word[]>;
  lessonId?: string;
  parts: { type: string; count: number }[];
}) {
  const unit = course.profile.unit ?? "mục";
  const lessons = book.lessons;
  const all = lessons.flatMap((l) => words.get(l.lessonId) ?? []);
  const lesson = lessons.find((l) => l.lessonId === lessonId) ?? lessons.find((l) => (words.get(l.lessonId) ?? []).length > 0) ?? lessons[0];
  const list = (lesson && words.get(lesson.lessonId)) ?? [];
  // chỉ xét những thứ Book này có dùng: phiên âm hay hình mà không mục nào có thì không tính là từng mục bị thiếu
  const fields = coverage(all).filter((c) => c.used).map((c) => c.field);
  return (
    <section className="space-y-3">
      <nav aria-label="Chọn Book" className="flex flex-wrap gap-1.5 text-sm">
        {course.books.map((b) => (
          <a key={b.n} href={href(course.key, b.n)} aria-current={b.n === book.n ? "page" : undefined} className={pill(b.n === book.n)}>
            {b.label}
          </a>
        ))}
      </nav>

      {all.length === 0 ? (
        <div className="banner-warning">
          {book.label} chưa có {unit} nào trên web (bài chưa có danh sách {unit}), nên chưa có gì để xem từng mục. Các chấm ở mỗi bài cho biết bài đang có những gì.
        </div>
      ) : (
        <Summary words={all} unit={unit} />
      )}

      <div className="grid gap-3 lg:grid-cols-[16rem_1fr]">
        <nav aria-label="Chọn bài" className="max-h-[70vh] space-y-1 overflow-y-auto text-sm">
          {lessons.map((l) => {
            const w = words.get(l.lessonId) ?? [];
            const missing = w.filter((x) => fields.some((f) => !hasField(x, f.key))).length;
            return (
              <a key={l.lessonId} href={href(course.key, book.n, l.lessonId)} aria-current={l.lessonId === lesson?.lessonId ? "page" : undefined} className={`${pill(l.lessonId === lesson?.lessonId)} block`}>
                <span className="font-medium">{l.lessonTitle}</span>
                <span className="block text-caption">{w.length ? `${w.length} ${unit}${missing ? `, ${missing} còn thiếu` : ", đủ cả"}` : `chưa có ${unit}`}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  {COMPONENTS.map((c) => (
                    <Dot key={c.key} s={lessonStates(l)[c.key]} title={`${l.lessonTitle} · ${c.label}`} />
                  ))}
                </span>
              </a>
            );
          })}
        </nav>

        {lesson && (
          <div className="min-w-0 space-y-3">
            <div>
              <h2 className="text-h2">{lesson.lessonTitle}</h2>
              <a href={`/learn/${lesson.courseSlug}/lessons/${lesson.lessonId}`} className="link text-sm" target="_blank" rel="noopener">
                Mở bài
              </a>
            </div>

            <div className="rounded-lg border border-token p-3 text-sm">
              <p className="font-semibold">Dùng chung cả bài</p>
              <p className="text-caption">Các thứ này thuộc cả bài, không riêng một {unit}.</p>
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {parts.length === 0 && <li>{GAP}</li>}
                {parts.map((p) => (
                  <li key={p.type}>
                    <span className="text-emerald-700 dark:text-emerald-300">✓ </span>
                    {PART_LABEL[p.type] ?? p.type}
                    {p.count > 1 ? ` (${p.count})` : ""}
                  </li>
                ))}
              </ul>
            </div>

            {list.length === 0 ? (
              <div className="banner-info">Bài này chưa có {unit} nào.</div>
            ) : (
              <ul className="space-y-2">
                {list.map((w, i) => (
                  <li key={`${w.term}-${i}`} className="rounded-lg border border-token p-3">
                    <p className="text-base font-semibold">{w.term}</p>
                    <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[9rem_1fr]">
                      {fields.map((f) => (
                        <div key={f.key} className="contents">
                          <dt className="text-muted">{f.label}</dt>
                          <dd className="min-w-0">
                            <Cell word={w} field={f} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
