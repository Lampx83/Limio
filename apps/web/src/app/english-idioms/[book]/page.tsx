import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import { IdiomsAllBooks, IdiomsCrumbs } from "@/components/IdiomsBookNav";
import { getIdiomsBook } from "@/lib/idiomsBooksData";
import { bookJsonLd, bookMetadata, endSentence, idiomsBookCount, idiomsBookHeading, idiomsBookImage } from "@/lib/idiomsBookSeo";
import { IDIOMS_BOOK_COUNT, idiomPath, idiomSlug, idiomsBookPath, idiomsBookTitle, parseBookParam } from "@/lib/idiomsBooks";
import { IDIOMS_LANDING_PATH, IDIOMS_SLUG, idiomsReadPath } from "@/lib/idiomsLanding";

/**
 * Trang công khai của một Book English Idioms (`/english-idioms/book-<n>`): chữ thật của cả Book (nghĩa, phiên âm, ví dụ từng cụm)
 * để Google lập chỉ mục và người tìm kiếm đọc được không cần đăng nhập; sách lật `/read/…` vẫn cần tài khoản nên chỉ là nút mời đọc.
 * Thầy Lâm 17/12/2026: «cuốn sách này công khai nội dung, hãy SEO cho nó thật tốt để người dùng đến với Limio».
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ book: string }> };

async function load(param: string) {
  const n = parseBookParam(param);
  return n ? getIdiomsBook(n) : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const book = await load((await props.params).book);
  // Book không có (hoặc khoá chưa đăng): không để Google lưu trang lỗi
  return book ? bookMetadata(book) : { title: "Book not found", robots: { index: false, follow: false } };
}

export default async function IdiomsBookPage(props: Props) {
  const book = await load((await props.params).book);
  if (!book) notFound();
  const count = idiomsBookCount(book);
  const all = book.lessons.flatMap((l) => l.idioms);
  const hasFilm = all.some((i) => i.film);
  const hasAudio = all.some((i) => i.audio);
  const extras = ["pictures", hasAudio && "audio", hasFilm && "short films"].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1");
  const prev = book.n > 1 ? book.n - 1 : null;
  const next = book.n < IDIOMS_BOOK_COUNT ? book.n + 1 : null;
  const step = "rounded-full border border-[#B08A3E] px-5 py-2.5 text-body font-semibold";

  return (
    <main lang="en" className="mx-auto max-w-4xl px-4 py-8">
      <JsonLd data={bookJsonLd(book)} />
      <IdiomsCrumbs items={[{ name: `Book ${book.n}` }]} />

      <header className="grid gap-6 sm:grid-cols-[13rem_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={idiomsBookImage(book.n)}
          width={900}
          height={1110}
          alt={`Cover of ${idiomsBookHeading(book)}, an English idioms book from Limio`}
          className="w-52 max-w-full rounded-lg shadow-md sm:w-full"
        />
        <div>
          <p className="text-meta font-semibold text-[#B08A3E]">English Idioms course · Book {book.n} of {IDIOMS_BOOK_COUNT}</p>
          <h1 className="text-h1 mt-1">{idiomsBookHeading(book)}</h1>
          <p className="text-body mt-3">
            Book {book.n} of the English Idioms course on Limio is called “{idiomsBookTitle(book.n)}”. It teaches {count} everyday English idioms in{" "}
            {book.lessons.length} short lessons. Below you will find the meaning, pronunciation and example sentences of every idiom in the Book; the
            online book and lessons add {extras}, quizzes and speaking practice.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={idiomsReadPath(book.n)} prefetch={false} rel="nofollow" className={`${step} bg-[#14332F] text-white`}>
              Read Book {book.n} online
            </Link>
            <Link href={`/catalog/${IDIOMS_SLUG}`} className={step}>
              About the course
            </Link>
          </div>
          <p className="text-meta mt-2 text-slate-500">Reading the illustrated online book needs a free Limio account.</p>
        </div>
      </header>

      <nav aria-label={`Lessons in Book ${book.n}`} className="mt-8">
        <h2 className="text-h3">Lessons in this Book</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-6 text-body">
          {book.lessons.map((l) => (
            <li key={l.lessonId}>
              <a href={`#lesson-${l.lesson}`} className="underline-offset-2 hover:underline">
                {l.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {book.lessons.map((l) => (
        <section key={l.lessonId} id={`lesson-${l.lesson}`} className="mt-10 scroll-mt-20">
          <h2 className="text-h2">{l.title}</h2>
          <ol className="mt-4 space-y-6">
            {l.idioms.map((x) => (
              <li key={x.anchor} id={idiomSlug(x.anchor)} className="scroll-mt-20 border-l-2 border-[#B08A3E] pl-4">
                <h3 className="text-h4">
                  <Link href={idiomPath(book.n, idiomSlug(x.anchor))} className="underline-offset-2 hover:underline">
                    {x.name}
                  </Link>
                </h3>
                {x.ipa && <p className="text-meta text-slate-500">{x.ipa}</p>}
                <p className="text-body mt-1">
                  <strong>Meaning:</strong> {endSentence(x.meaning)}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-body italic marker:text-[#B08A3E]">
                  {x.examples.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <section className="mt-12 rounded-xl border border-[#B08A3E]/50 bg-[#fbf6e8] p-5 dark:bg-transparent">
        <h2 className="text-h3">Learn these {count} idioms with pictures and practice</h2>
        <p className="text-body mt-2">
          The online Book {book.n} turns this list into an illustrated flipbook. The full course adds {extras}, quizzes and a speaking room to practise with.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href={idiomsReadPath(book.n)} prefetch={false} rel="nofollow" className={`${step} bg-[#14332F] text-white`}>
            Read Book {book.n} online
          </Link>
          <Link href={IDIOMS_LANDING_PATH} className={step}>
            Meet the English Idioms course
          </Link>
        </div>
      </section>

      <nav aria-label="Previous and next Book" className="mt-8 flex justify-between gap-3">
        {prev ? (
          <Link href={idiomsBookPath(prev)} className={step}>
            ← Book {prev}: {idiomsBookTitle(prev)}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={idiomsBookPath(next)} className={step}>
            Book {next}: {idiomsBookTitle(next)} →
          </Link>
        )}
      </nav>

      <IdiomsAllBooks current={book.n} />
    </main>
  );
}
