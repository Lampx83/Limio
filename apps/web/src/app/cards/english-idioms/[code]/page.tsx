import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { prisma } from "@feedbackme/db";
import { cardRef, cardsOfBook, parseIdiomSection, type CardRef, type IdiomCard } from "@/lib/idiomCards";

export const dynamic = "force-dynamic";

type Card = CardRef & IdiomCard;
type Props = { params: Promise<{ code: string }> };

const loadBook = cache(async (book: number): Promise<Card[]> => {
  const refs = cardsOfBook(book);
  const items = await prisma.contentItem.findMany({
    where: { type: "richtext", lessonId: { in: [...new Set(refs.map((r) => r.lessonId))] } },
    orderBy: { orderIndex: "asc" },
    select: { lessonId: true, payload: true },
  });
  return refs.flatMap((ref) => {
    const html = items.filter((i) => i.lessonId === ref.lessonId).map((i) => (i.payload as { html?: string }).html ?? "").join("");
    const card = parseIdiomSection(html, ref.anchor);
    return card ? [{ ...ref, ...card }] : [];
  });
});

async function findCard(code: string) {
  const ref = cardRef(code);
  if (!ref) return null;
  const book = await loadBook(ref.book);
  const at = book.findIndex((c) => c.code === ref.code);
  return at < 0 ? null : { card: book[at]!, previous: book[at - 1], next: book[at + 1], book };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const found = await findCard(params.code);
  if (!found) return { title: "Card not found" };
  const { card } = found;
  return {
    title: card.name,
    description: card.meaning,
    openGraph: { title: card.name, description: card.meaning, images: card.picture ? [card.picture] : [] },
    robots: { index: false, follow: false },
  };
}

const pathOf = (code: string) => `/cards/english-idioms/${code}`;

/**
 * Trang mở khi quét mã QR trên thẻ flashcard: công khai, không cần đăng nhập, ưu tiên điện thoại. Chỉ hiện đúng phần của thẻ
 * (phim, tiếng đọc, nghĩa, ví dụ) và danh sách các thẻ cùng Book; cả bài học vẫn cần đăng nhập.
 */
export default async function CardPage(props: Props) {
  const params = await props.params;
  const found = await findCard(params.code);
  if (!found) notFound();
  const { card, previous, next, book } = found;
  const step = "rounded-full border border-[#B08A3E] px-5 py-2.5 text-body font-semibold";

  return (
    <main className="mx-auto max-w-2xl px-4 py-5" lang="en">
      <p className="mb-3 flex justify-between text-meta text-slate-500">
        <span>Book {card.book}</span>
        <span>
          Card {card.number} of {book.length}
        </span>
      </p>

      {card.film ? (
        <video key={card.code} controls playsInline preload="metadata" poster={card.film.poster ?? (card.picture || undefined)} src={card.film.src} className="aspect-video w-full rounded-xl bg-black">
          {card.film.captions && <track kind="captions" src={card.film.captions} srcLang="en" label="English" default />}
        </video>
      ) : (
        card.picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.picture} alt={card.name} className="w-full rounded-xl" />
        )
      )}

      <h1 className="text-h1 mt-5">{card.name}</h1>
      {card.ipa && <p className="text-body text-slate-500">{card.ipa}</p>}
      {card.audio && <audio key={card.code} controls preload="none" src={card.audio} className="mt-3 w-full" />}

      <p className="text-h4 mt-5">{card.meaning}</p>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-body italic marker:text-[#B08A3E]">
        {card.examples.map((example) => (
          <li key={example}>{example}</li>
        ))}
      </ul>

      {card.film && card.picture && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.picture} alt={card.name} loading="lazy" className="mt-6 w-full rounded-xl" />
      )}

      <nav className="mt-6 flex justify-between gap-3" aria-label="Cards">
        {previous ? (
          <Link href={pathOf(previous.code)} className={step}>
            Previous card
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={pathOf(next.code)} className={`${step} bg-[#14332F] text-white`}>
            Next card
          </Link>
        )}
      </nav>

      <h2 className="text-h3 mt-10">All {book.length} cards</h2>
      <ol className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {book.map((c) => (
          <li key={c.code}>
            <Link
              href={pathOf(c.code)}
              aria-current={c.code === card.code ? "page" : undefined}
              className="block overflow-hidden rounded-lg border border-slate-200 aria-[current=page]:border-2 aria-[current=page]:border-[#B08A3E] dark:border-slate-700"
            >
              {c.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.picture} alt="" loading="lazy" className="aspect-video w-full object-cover" />
              ) : (
                <span className="block aspect-video w-full bg-slate-100 dark:bg-slate-800" />
              )}
              <span className="block px-2 py-1.5 text-meta">
                {c.number}. {c.name}
              </span>
            </Link>
          </li>
        ))}
      </ol>

      <p className="mt-8 text-meta text-slate-500">
        Quizzes and speaking practice are in{" "}
        <Link href={`/learn/english-idioms/lessons/${card.lessonId}#${card.anchor}`} className="underline">
          the full lesson
        </Link>{" "}
        (free account).
      </p>
    </main>
  );
}
