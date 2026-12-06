import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Film, Headphones, ListChecks, MessagesSquare, Palette, ScanLine } from "lucide-react";
import { LimeSliceIcon } from "@/components/BrandIcons";
import { IDIOMS_BOOK_SLOTS, IDIOMS_COPY, IDIOMS_SLUG, type IdiomsLang } from "@/lib/idiomsLanding";

/**
 * Trang giới thiệu khoá English Idioms (/english-idioms), cùng bố cục với trang /hsk và /micro4asia: đầu trang, hero, dải số liệu,
 * lưới nội dung, các Book, ba bước, chân trang. Màu lấy từ bìa sách (lục đậm, vàng kim, kem). Server component, không gọi DB.
 */
const ICONS = [Palette, Film, Headphones, MessagesSquare, ListChecks, ScanLine];
/** Vải bìa của từng Book: nền đậm và màu chữ vàng kem (khớp .cloth1 … .cloth5 trong scripts/content/english-idioms/book/book.css). */
const BOOK_TONES = [
  { bg: "#134a44", fg: "#f0e0b0" },
  { bg: "#1c2a5a", fg: "#f0e0b0" },
  { bg: "#6b3a1e", fg: "#f0e0b0" },
  { bg: "#5a1a2b", fg: "#f0e0b0" },
  { bg: "#3d2a63", fg: "#f0e0b0" },
];

export default function IdiomsLanding({ lang, children }: { lang: IdiomsLang; children?: React.ReactNode }) {
  const c = IDIOMS_COPY[lang];
  const other: IdiomsLang = lang === "en" ? "vi" : "en";
  const start = `/catalog/${IDIOMS_SLUG}`;
  const read = `/read/${IDIOMS_SLUG}`;

  return (
    <div lang={lang} className="min-h-screen bg-[#fbf6ea] text-slate-800" style={{ fontFamily: "var(--font-inter), system-ui, sans-serif", colorScheme: "light" }}>
      <style>{"[data-app-chrome]{display:none !important}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}"}</style>
      {children}

      <header className="border-b border-[#e9dcb8] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 lg:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-2" aria-label="Limio">
            <LimeSliceIcon className="h-9 w-9 shrink-0 transition-transform duration-300 group-hover:rotate-[30deg] sm:h-11 sm:w-11" />
            <span className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Lim<span className="text-pink-500">io</span>
            </span>
          </Link>
          <Link
            href={lang === "en" ? `/english-idioms?lang=${other}` : "/english-idioms"}
            hrefLang={other}
            lang={other}
            aria-label={c.switchLabel}
            className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-semibold text-slate-700 transition-colors hover:border-[#b0853a]"
          >
            {c.switchTo}
          </Link>
        </div>
      </header>

      <section className="bg-[#0f5e57] text-white" style={{ backgroundImage: "radial-gradient(ellipse 70% 90% at 78% 40%, #17806f 0%, transparent 65%)" }}>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:px-6 lg:py-20">
          <div className="motion-safe:animate-fade-in-up">
            <p className="flex items-center gap-3 text-sm font-semibold text-[#ecdcb0]">
              <span className="h-1 w-10 rounded-full bg-[#dcb461]" aria-hidden />
              {c.eyebrow}
            </p>
            <h1 className="mt-5 text-[2.5rem] font-extrabold leading-[1.1] tracking-tight sm:text-6xl">
              {c.heroLead} <span className="text-[#f1d584]">{c.heroAccent}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#e6f1ee]">{c.intro}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={start} prefetch={false} className="inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-7 py-3.5 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:bg-white">
                {c.start}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href={read} prefetch={false} className="inline-flex items-center gap-2 rounded-full border border-white/60 px-7 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white/10">
                <BookOpen className="h-4 w-4" aria-hidden />
                {c.readBook}
              </Link>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[22rem] lg:max-w-none">
            <Image
              src="/brand/idioms/book1-cover.jpg"
              alt="English Idioms, Book 1: the cover: a girl and her grandfather reading a book under an apple tree"
              width={900}
              height={1103}
              priority
              className="h-auto w-full rounded-md shadow-2xl shadow-black/50 ring-1 ring-[#dcb461]/60 lg:rotate-[2.5deg] lg:transition-transform lg:duration-500 lg:hover:rotate-0"
            />
          </div>
        </div>
      </section>

      <section className="bg-[#f3e7c6]">
        <dl className="mx-auto grid max-w-6xl grid-cols-3 gap-px px-4 lg:px-6">
          {c.stats.map((st) => (
            <div key={st.label} className="px-2 py-5 sm:px-4">
              <dt className="sr-only">{st.label}</dt>
              <dd className="flex flex-col items-baseline gap-0.5 sm:flex-row sm:gap-2">
                <span className="text-3xl font-extrabold text-[#0f5e57]">{st.n}</span>
                <span className="text-sm font-medium text-slate-800">{st.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 lg:px-6 lg:py-20">
        <Title>{c.insideTitle}</Title>
        <p className="mt-3 max-w-2xl text-slate-600">{c.insideSub}</p>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {c.inside.map((it, i) => {
            const Icon = ICONS[i] ?? Palette;
            return (
              <li key={it.t} className="rounded-3xl border border-[#e9dcb8] bg-white p-6 shadow-sm">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0f5e57] text-[#f1d584]">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{it.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{it.d}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 lg:px-6 lg:py-20">
          <Title>{c.booksTitle}</Title>
          <p className="mt-3 max-w-2xl text-slate-600">{c.booksSub}</p>
          <ul className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: IDIOMS_BOOK_SLOTS }, (_, i) => {
              const open = i === 0;
              const body = (
                <div
                  className={`flex aspect-[196/241] flex-col items-center justify-between rounded-md p-4 text-center shadow-lg ring-1 ring-[#b0853a]/50 ${open ? "" : "opacity-60"}`}
                  style={{ backgroundColor: BOOK_TONES[i]?.bg, color: BOOK_TONES[i]?.fg }}
                >
                  <span className="text-sm font-semibold">English Idioms</span>
                  <span className="text-4xl font-extrabold">{i + 1}</span>
                  <span className="text-xs">{open ? c.bookOpen : c.bookSoon}</span>
                </div>
              );
              return (
                <li key={i}>
                  {open ? (
                    <Link href={start} prefetch={false} className="block transition-transform hover:-translate-y-1" aria-label={c.bookIntro}>{body}</Link>
                  ) : (
                    body
                  )}
                  {open && <p className="mt-3 text-center text-sm font-semibold text-slate-800">{c.bookIntro}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 lg:px-6 lg:py-20">
        <Title>{c.stepsTitle}</Title>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {c.steps.map((s, i) => (
            <li key={s.t} className="rounded-3xl bg-[#0f5e57] p-6 text-white">
              <span className="text-5xl font-extrabold text-[#dcb461]/80">{i + 1}</span>
              <h3 className="mt-3 text-xl font-bold">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#e6f1ee]">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14 lg:px-6 lg:pb-20">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl border border-[#e9dcb8] bg-white p-7">
            <h3 className="text-xl font-bold text-[#0f5e57]">{c.freeTitle}</h3>
            <p className="mt-2 leading-relaxed text-slate-600">{c.freeBody}</p>
          </div>
          <div className="rounded-3xl border border-[#e9dcb8] bg-[#f3e7c6] p-7">
            <h3 className="text-xl font-bold text-[#7a3a22]">{c.paperTitle}</h3>
            <p className="mt-2 leading-relaxed text-slate-700">{c.paperBody}</p>
          </div>
        </div>
        <div className="mt-12 text-center">
          <p className="text-2xl font-extrabold text-slate-900">{c.closing}</p>
          <Link href={start} prefetch={false} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#0f5e57] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#0f5e57]/30 transition-all hover:-translate-y-0.5 hover:bg-[#0c4a45]">
            {c.start}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <footer className="border-t border-[#e9dcb8] bg-white py-6 text-center text-sm text-slate-500">{c.footnote}</footer>
    </div>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
      <span className="h-1.5 w-10 shrink-0 rounded-full bg-[#dcb461]" aria-hidden />
      {children}
    </h2>
  );
}
