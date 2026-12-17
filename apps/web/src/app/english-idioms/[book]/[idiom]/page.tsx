import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import { IdiomsCrumbs } from "@/components/IdiomsBookNav";
import { getIdiomsBook } from "@/lib/idiomsBooksData";
import { endSentence, idiomJsonLd, idiomMetadata, idiomsBookHeading } from "@/lib/idiomsBookSeo";
import { idiomPath, idiomSlug, idiomsBookPath, parseBookParam } from "@/lib/idiomsBooks";
import { IDIOMS_SLUG, idiomsReadPath } from "@/lib/idiomsLanding";

/**
 * Trang công khai của một thành ngữ (`/english-idioms/book-<n>/<thành-ngữ>`): nghĩa, phiên âm, ví dụ, chuyện nguồn gốc và mẹo luyện,
 * lấy từ chính bài học. Đây là trang người tìm «<thành ngữ> meaning» sẽ gặp; sách lật và bài học đầy đủ vẫn cần tài khoản.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ book: string; idiom: string }> };

async function load(params: { book: string; idiom: string }) {
  const n = parseBookParam(params.book);
  const book = n ? await getIdiomsBook(n) : null;
  if (!book) return null;
  for (const [li, lesson] of book.lessons.entries()) {
    const at = lesson.idioms.findIndex((x) => idiomSlug(x.anchor) === params.idiom);
    if (at >= 0) {
      const flat = book.lessons.flatMap((l) => l.idioms);
      const x = lesson.idioms[at]!;
      const i = flat.indexOf(x);
      return { book, lesson, lessonIndex: li, idiom: x, previous: flat[i - 1], next: flat[i + 1] };
    }
  }
  return null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(await props.params);
  return found ? idiomMetadata(found.book, found.idiom) : { title: "Idiom not found", robots: { index: false, follow: false } };
}

export default async function IdiomPage(props: Props) {
  const found = await load(await props.params);
  if (!found) notFound();
  const { book, lesson, idiom: x, previous, next } = found;
  const step = "rounded-full border border-[#B08A3E] px-5 py-2.5 text-body font-semibold";
  const here = (i: { anchor: string }) => idiomPath(book.n, idiomSlug(i.anchor));

  return (
    <main lang="en" className="mx-auto max-w-2xl px-4 py-8">
      <JsonLd data={idiomJsonLd(book, x)} />
      <IdiomsCrumbs items={[{ name: `Book ${book.n}`, href: idiomsBookPath(book.n) }, { name: x.name }]} />

      <h1 className="text-h1">{x.name}</h1>
      {x.ipa && <p className="text-body text-slate-500">{x.ipa}</p>}
      {x.register && <p className="text-meta mt-1 text-slate-500">{x.register}</p>}
      {x.audio && <audio controls preload="none" src={x.audio} className="mt-3 w-full" aria-label={`Listen to “${x.name}”`} />}

      <h2 className="text-h3 mt-6">What does “{x.name}” mean?</h2>
      <p className="text-h4 mt-2">{endSentence(x.meaning)}</p>

      <h2 className="text-h3 mt-6">Example sentences</h2>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-body italic marker:text-[#B08A3E]">
        {x.examples.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>

      {x.film ? (
        <video controls playsInline preload="none" poster={x.film.poster ?? (x.picture || undefined)} src={x.film.src} className="mt-6 aspect-video w-full rounded-xl bg-black">
          {x.film.captions && <track kind="captions" src={x.film.captions} srcLang="en" label="English" default />}
        </video>
      ) : (
        x.picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={x.picture} alt={`Illustration for the English idiom “${x.name}”`} loading="lazy" className="mt-6 w-full rounded-xl" />
        )
      )}

      {x.tip && (
        <>
          <h2 className="text-h3 mt-6">Practice tip</h2>
          <p className="text-body mt-2">{x.tip}</p>
        </>
      )}

      {x.origin && (
        <>
          <h2 className="text-h3 mt-6">Behind the words{x.origin.title ? `: ${x.origin.title}` : ""}</h2>
          {x.origin.paragraphs.map((p) => (
            <p key={p} className="text-body mt-2">
              {p}
            </p>
          ))}
          {x.origin.sources.length > 0 && (
            <p className="text-meta mt-2 text-slate-500">
              Sources:{" "}
              {x.origin.sources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && ", "}
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {s.name}
                  </a>
                </span>
              ))}
            </p>
          )}
        </>
      )}

      <section className="mt-8 rounded-xl border border-[#B08A3E]/50 bg-[#fbf6e8] p-5 dark:bg-transparent">
        <h2 className="text-h4">Learn it in the full course</h2>
        <p className="text-body mt-1">
          “{x.name}” is in {idiomsBookHeading(book)}, {lesson.title}. The lesson adds pictures, quizzes and a speaking room (free Limio account).
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href={idiomsReadPath(book.n)} prefetch={false} rel="nofollow" className={`${step} bg-[#14332F] text-white`}>
            Read Book {book.n} online
          </Link>
          <Link href={`/catalog/${IDIOMS_SLUG}`} className={step}>
            About the course
          </Link>
        </div>
      </section>

      <nav aria-label="Previous and next idiom" className="mt-6 flex justify-between gap-3">
        {previous ? (
          <Link href={here(previous)} className={step}>
            ← {previous.name}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={here(next)} className={step}>
            {next.name} →
          </Link>
        )}
      </nav>

      <h2 className="text-h3 mt-10">More idioms from {lesson.title}</h2>
      <ul className="mt-2 grid gap-1 text-body sm:grid-cols-2">
        {lesson.idioms.map((i) => (
          <li key={i.anchor}>
            {i === x ? (
              <span aria-current="page" className="font-semibold">
                {i.name}
              </span>
            ) : (
              <Link href={here(i)} className="underline-offset-2 hover:underline">
                {i.name}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p className="text-body mt-4">
        <Link href={idiomsBookPath(book.n)} className="underline">
          See all {book.lessons.reduce((s, l) => s + l.idioms.length, 0)} idioms in {idiomsBookHeading(book)}
        </Link>
      </p>
    </main>
  );
}
