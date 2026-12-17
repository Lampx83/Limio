import { KINDS } from "@/lib/bookMachine/kinds";
import type { NucleusKindKey } from "@/lib/bookMachine/types";
import type { ComponentKey } from "@/lib/courseProfiles";
import type { TreeBook, TreeData, TreeLesson } from "./loadTree";

const PARTS: [ComponentKey, string][] = [
  ["chu", "Bài"],
  ["tu", "Từ"],
  ["am", "Tiếng"],
  ["baitap", "Bài tập"],
  ["tranh", "Tranh"],
  ["phim", "Phim"],
];

function Coverage({ lesson }: { lesson: TreeLesson }) {
  if (!lesson.webMeasured) return <span className="text-caption">chưa đo</span>;
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Bài này đã có gì trên web">
      {PARTS.map(([key, label]) => {
        const has = lesson.have[key] === true;
        return (
          <li key={key} className={`rounded-full px-2 py-0.5 text-xs ${has ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : "bg-[rgb(var(--surface-muted))]"}`}>
            {`${label}: ${has ? "có" : "thiếu"}`}
          </li>
        );
      })}
    </ul>
  );
}

function Lesson({ lesson }: { lesson: TreeLesson }) {
  return (
    <li className="rounded-lg border border-token px-3 py-2">
      <details>
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">{lesson.title}</span>
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-caption whitespace-nowrap">{`${lesson.nuclei.length} đơn vị`}</span>
            <Coverage lesson={lesson} />
          </span>
        </summary>
        <ol className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {lesson.nuclei.map((n) => (
            <li key={n.key} className="text-sm">
              {n.label}
              <span className="text-caption">{` · ${KINDS[n.kind as NucleusKindKey]?.label ?? n.kind}`}</span>
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

const countItems = (book: TreeBook) => book.lessons.reduce((n, l) => n + l.nuclei.length, 0);

function Book({ book, collapsedHref }: { book: TreeBook; collapsedHref?: string }) {
  // Sách lớn (HSK có hàng nghìn đơn vị): Book không mở chỉ còn một dòng tóm tắt, bấm vào để mở
  if (collapsedHref) {
    return (
      <p className="text-sm">
        <a href={collapsedHref} className="link font-medium">
          {book.title}
        </a>
        <span className="text-caption">{` · ${book.lessons.length} bài, ${countItems(book)} đơn vị`}</span>
      </p>
    );
  }
  return (
    <section className="space-y-2">
      <h4 className="text-h4">{book.title}</h4>
      {book.lessons.length ? (
        <ul className="space-y-2">{book.lessons.map((l) => <Lesson key={l.code} lesson={l} />)}</ul>
      ) : (
        <p className="text-meta">Book này chưa có Lesson nào trong sổ cái.</p>
      )}
    </section>
  );
}

/** Cây sổ cái của một giáo trình: Collection → Book → Lesson → đơn vị, chỉ đọc. */
export function TreeView({ data, openBook, bookHref }: { data: TreeData; /** chỉ mở đầy đủ Book này, các Book khác thu gọn */ openBook?: string; bookHref?: (bookCode: string) => string }) {
  const bookView = (b: TreeBook) => <Book key={b.code} book={b} collapsedHref={openBook !== undefined && b.code !== openBook && bookHref ? bookHref(b.code) : undefined} />;
  const summary = Object.entries(data.kindCounts).map(([kind, n]) => `${n} ${KINDS[kind as NucleusKindKey]?.label.toLowerCase() ?? kind}`).join(", ");
  return (
    <div className="space-y-6">
      <p className="text-meta">{`${data.title}: ${summary || "chưa có đơn vị"}`}</p>
      {data.gaps.length > 0 && (
        <div className="banner-info space-y-1">
          <p className="font-medium">Chỗ chưa có dữ liệu thật</p>
          <ul className="list-disc pl-5">{data.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
        </div>
      )}
      {data.collections.map((c) => (
        <section key={c.code} className="space-y-4">
          <h3 className="text-h3">{c.title}</h3>
          {c.books.map(bookView)}
        </section>
      ))}
      {data.looseBooks.length > 0 && (
        <section className="space-y-4">
          {data.collections.length > 0 && <h3 className="text-h3">Ngoài Collection</h3>}
          {data.looseBooks.map(bookView)}
        </section>
      )}
    </div>
  );
}
