import { clothOf, coverWall } from "@/lib/idiomsCover";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Film, Gift, Headphones, ListChecks, MessagesSquare, Palette, Play, Printer, ScanLine } from "lucide-react";
import { AudioDemo, QuizDemo } from "@/components/IdiomsDemos";
import { LimeSliceIcon } from "@/components/BrandIcons";
import { IDIOMS_COPY, IDIOMS_SLUG, idiomsCollections, type IdiomsCollection, type IdiomsLang } from "@/lib/idiomsLanding";

/**
 * Trang giới thiệu khoá English Idioms (/english-idioms). Làm như một cuốn sách tranh: tiêu đề chữ có chân (serif), khung vòm của sách,
 * màu lấy từ bìa (lục đậm, vàng kim, kem), xen kẽ nền sáng và tối để trang có nhịp. Mục «Nếm thử» và «Nhà Rosie» dùng ảnh thật của khoá
 * (public/brand/idioms). Chỉ bày 5 Book đầu, ô cuối dẫn vào khoá. Server component, không gọi DB.
 */
const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif";
const ICONS = [Palette, Film, Headphones, MessagesSquare, ListChecks, ScanLine];
/** Vải bìa của từng Book (khớp .cloth1 … .cloth5 trong scripts/content/english-idioms/book/book.css). Book 1 dùng ảnh bìa thật. */
const ARCH = "rounded-t-[999px] rounded-b-2xl";
/** Mọi demo trong mục «Trong một Book có gì» cùng dùng một thành ngữ để người xem thấy sáu cách gặp nó. Câu nghe là câu mở đầu phim 602a. */
const DEMO_IDIOM = "easier said than done";
const DEMO_LINE = "Farmer Joe, lifting that pumpkin is easier said than done!";
const QUIZ_OPTIONS = ["a piece of cake", "easier said than done", "sleep on it"];

export default function IdiomsLanding({ lang, children }: { lang: IdiomsLang; children?: React.ReactNode }) {
  const c = IDIOMS_COPY[lang];
  const other: IdiomsLang = lang === "en" ? "vi" : "en";
  const start = `/catalog/${IDIOMS_SLUG}`;
  const read = `/read/${IDIOMS_SLUG}`;
  const [first, ...rest] = idiomsCollections() as [IdiomsCollection, ...IdiomsCollection[]];

  return (
    <div lang={lang} className="min-h-screen bg-[#fbf6ea] text-slate-800" style={{ fontFamily: "var(--font-inter), system-ui, sans-serif", colorScheme: "light" }}>
      <style>{"[data-app-chrome]{display:none !important}@keyframes idScan{0%,100%{opacity:.35;transform:scale(1.04)}50%{opacity:1;transform:scale(1)}}.id-scan{animation:idScan 2.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.id-scan{animation:none}}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}"}</style>
      {children}

      {/* ── Đầu trang và hero ───────────────────────────────────────────────── */}
      <section
        className="relative overflow-hidden bg-[#0d4f49] text-white"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 60% 80% at 80% 35%, #1b8b78 0%, transparent 62%), radial-gradient(ellipse 50% 60% at 5% 100%, #0a3a36 0%, transparent 70%)",
        }}
      >
        <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 1px, transparent 1px 22px)" }} aria-hidden />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 lg:px-6">
          <Link href="/" className="group flex shrink-0 items-center gap-2" aria-label="Limio">
            <LimeSliceIcon className="h-9 w-9 shrink-0 transition-transform duration-300 group-hover:rotate-[30deg] sm:h-10 sm:w-10" />
            <span className="text-2xl font-bold tracking-tight text-white sm:text-[1.7rem]">
              Lim<span className="text-[#f1d584]">io</span>
            </span>
          </Link>
          <Link
            href={lang === "en" ? `/english-idioms?lang=${other}` : "/english-idioms"}
            hrefLang={other}
            lang={other}
            aria-label={c.switchLabel}
            className="rounded-full border border-white/35 px-4 py-1.5 text-sm font-semibold text-white/90 transition-colors hover:border-[#f1d584] hover:text-[#f1d584]"
          >
            {c.switchTo}
          </Link>
        </header>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-28 pt-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-6 lg:pb-36 lg:pt-10">
          <div className="motion-safe:animate-fade-in-up">
            <p className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.16em] text-[#ecdcb0]">
              <span className="h-px w-10 bg-[#dcb461]" aria-hidden />
              {c.eyebrow}
            </p>
            <h1 className="mt-6 text-[2.6rem] font-bold leading-[1.08] tracking-tight sm:text-6xl lg:text-[4.2rem]" style={{ fontFamily: SERIF }}>
              {c.heroLead}{" "}
              <span className="italic text-[#f1d584]">{c.heroAccent}</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-[#e3efec]">{c.intro}</p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href={start} prefetch={false} className="inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-7 py-3.5 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-white">
                {c.start}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href={read} prefetch={false} className="inline-flex items-center gap-2 rounded-full border border-white/50 px-7 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white/10">
                <BookOpen className="h-4 w-4" aria-hidden />
                {c.readBook}
              </Link>
            </div>
          </div>

          {/* Bìa Book 1 với hai bức tranh «rơi» ra ngoài, như đang lật sách */}
          <div className="relative mx-auto w-full max-w-[21rem] lg:max-w-[26rem]">
            <div className="absolute -inset-6 rounded-full bg-[#dcb461]/10 blur-3xl" aria-hidden />
            <Image
              src="/brand/idioms/book1-cover.jpg"
              alt="English Idioms, Book 1: the cover: a girl and her grandfather reading a book under an apple tree"
              width={900}
              height={1103}
              priority
              className="relative h-auto w-full rounded-md shadow-2xl shadow-black/60 ring-1 ring-[#dcb461]/60 lg:rotate-[2deg]"
            />
            <figure className="absolute -bottom-8 -left-6 hidden w-36 -rotate-6 rounded-lg bg-[#fbf6ea] p-1.5 pb-5 shadow-xl shadow-black/40 sm:block lg:-left-14 lg:w-44">
              <Image src={`/brand/idioms/taste-${c.taste[0]!.img}.webp`} alt="" width={800} height={446} className="h-auto w-full rounded" />
              <figcaption className="absolute inset-x-0 bottom-1 text-center text-[0.68rem] italic text-slate-600" style={{ fontFamily: SERIF }}>{c.taste[0]!.idiom}</figcaption>
            </figure>
            <figure className="absolute -right-4 top-10 hidden w-32 rotate-6 rounded-lg bg-[#fbf6ea] p-1.5 pb-5 shadow-xl shadow-black/40 sm:block lg:-right-12 lg:w-40">
              <Image src={`/brand/idioms/taste-${c.taste[1]!.img}.webp`} alt="" width={800} height={446} className="h-auto w-full rounded" />
              <figcaption className="absolute inset-x-0 bottom-1 text-center text-[0.68rem] italic text-slate-600" style={{ fontFamily: SERIF }}>{c.taste[1]!.idiom}</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ── Dải số liệu nổi lên giữa hero và phần sau ───────────────────────── */}
      <div className="relative z-10 mx-auto -mt-14 max-w-4xl px-4 lg:px-6">
        <dl className="grid grid-cols-3 divide-x divide-[#e9dcb8] rounded-2xl border border-[#e9dcb8] bg-white py-5 shadow-xl shadow-[#0d4f49]/10">
          {c.stats.map((st) => (
            <div key={st.label} className="px-3 text-center sm:px-6">
              <dt className="sr-only">{st.label}</dt>
              <dd>
                <span className="block text-3xl font-bold text-[#0f5e57] sm:text-4xl" style={{ fontFamily: SERIF }}>{st.n}</span>
                <span className="mt-1 block text-xs font-medium text-slate-600 sm:text-sm">{st.label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* ── Nếm thử: sáu bức tranh trong khung vòm ──────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.tasteTitle}</Title>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.tasteSub}</p>
        <ul className="mt-14 grid grid-cols-2 gap-x-5 gap-y-12 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-4">
          {c.taste.map((it, i) => (
            <li key={it.img} className={i % 2 ? "lg:translate-y-8" : ""}>
              <div className={`${ARCH} overflow-hidden bg-[#fbf3dc] shadow-lg shadow-[#b0853a]/20 ring-1 ring-[#b0853a]/40 ring-offset-4 ring-offset-[#fbf6ea]`}>
                <Image src={`/brand/idioms/taste-${it.img}.webp`} alt={it.idiom} width={800} height={446} className="aspect-[3/4] h-auto w-full object-cover" />
              </div>
              <p className="mt-5 text-center text-lg font-semibold leading-snug text-slate-900" style={{ fontFamily: SERIF }}>{it.idiom}</p>
              <p className="mt-1 text-center text-sm leading-snug text-slate-500">{it.mean}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Nhà Rosie ───────────────────────────────────────────────────────── */}
      <section className="bg-[#f1e4bf]" style={{ backgroundImage: "radial-gradient(circle at 12% 0%, #f8eecf 0%, transparent 45%)" }}>
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-24">
          <Title>{c.familyTitle}</Title>
          <p className="mt-4 max-w-2xl text-lg text-slate-700">{c.familySub}</p>
          <ul className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-4">
            {c.family.map((p) => (
              <li key={p.img} className="text-center">
                <div className={`${ARCH} mx-auto w-full max-w-[11rem] overflow-hidden bg-[#fbf6ea] shadow-md shadow-[#7a3a22]/15 ring-1 ring-[#b0853a]/50 ring-offset-4 ring-offset-[#f1e4bf]`}>
                  <Image src={`/brand/idioms/family-${p.img}.jpg`} alt={p.name} width={480} height={600} className="aspect-[4/5] h-auto w-full object-cover" />
                </div>
                <p className="mt-4 text-lg font-semibold text-[#0f4a45]" style={{ fontFamily: SERIF }}>{p.name}</p>
                <p className="text-sm leading-snug text-slate-600">{p.role}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Trong một Book có gì: mỗi ô là một demo thật của cùng thành ngữ «easier said than done» (bài 602a) ── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.insideTitle}</Title>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.insideSub}</p>
        <div className="mt-14 grid gap-5 lg:grid-cols-6">
          {/* 1. Tranh: một trang thật của sách */}
          <DemoCard i={0} it={c.inside[0]} className="lg:col-span-2" center>
            <figure className="mx-auto max-w-[21rem] rotate-[-1.5deg] rounded-md bg-white p-1.5 shadow-[0_18px_34px_-14px_rgba(80,50,10,.45)] ring-1 ring-[#d9c58f]">
              <Image src="/brand/idioms/page-easier.jpg" alt={`${DEMO_IDIOM}: ${c.demo.pictureCap}`} width={720} height={888} className="h-auto w-full rounded-sm" />
            </figure>
            <p className="mt-4 text-center text-sm italic text-slate-500">{c.demo.pictureCap}</p>
          </DemoCard>

          {/* 2. Phim ngắn: phát được ngay, kèm dải bốn cảnh */}
          <DemoCard i={1} it={c.inside[1]} className="lg:col-span-4">
            <div className="overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-black/10">
              <video
                className="aspect-video h-auto w-full"
                src="/brand/idioms/film-easier.mp4"
                poster="/brand/idioms/film-easier-poster.jpg"
                controls
                playsInline
                preload="none"
                aria-label={`${DEMO_IDIOM}: ${c.demo.filmCap}`}
              />
            </div>
            <p className="mt-3 text-sm text-slate-500">{c.demo.filmCap}</p>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[#a8803a]">{c.demo.scenes}</p>
            <ol className="mt-2 grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => (
                <li key={n} className="relative overflow-hidden rounded-lg ring-1 ring-[#d9c58f]">
                  <Image src={`/brand/idioms/film-easier-${n}.webp`} alt="" width={480} height={270} className="aspect-video h-auto w-full object-cover" />
                  <span className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0f4a45]/85 text-[0.65rem] font-bold text-white">{n}</span>
                </li>
              ))}
            </ol>
          </DemoCard>

          {/* 3. Audio */}
          <DemoCard i={2} it={c.inside[2]} className="lg:col-span-2">
            <AudioDemo src="/brand/idioms/say-easier.m4a" line={DEMO_LINE} idiom={DEMO_IDIOM} listen={c.demo.listen} sayIt={c.demo.sayIt} />
          </DemoCard>

          {/* 4. Chat với Rosie */}
          <DemoCard i={3} it={c.inside[3]} className="lg:col-span-2">
            <div className="space-y-2.5 rounded-2xl bg-[#f6eedb] p-4 ring-1 ring-[#e6d6ad]">
              {c.demo.chat.map((m, k) =>
                m.me ? (
                  <p key={k} className="ml-8 rounded-2xl rounded-br-sm bg-[#0f5e57] px-3.5 py-2 text-[0.9rem] leading-snug text-white">{m.text}</p>
                ) : (
                  <div key={k} className="flex items-end gap-2">
                    <Image src="/brand/idioms/family-rosie.jpg" alt="Rosie" width={64} height={80} className="h-8 w-8 shrink-0 rounded-full object-cover object-top ring-2 ring-white" />
                    <p className="mr-4 rounded-2xl rounded-bl-sm bg-white px-3.5 py-2 text-[0.9rem] leading-snug text-slate-800 shadow-sm">{m.text}</p>
                  </div>
                ),
              )}
            </div>
            <p className="mt-3 text-sm italic text-slate-500">{c.demo.chatNote}</p>
          </DemoCard>

          {/* 5. Quiz và lịch ôn */}
          <DemoCard i={4} it={c.inside[4]} className="lg:col-span-2">
            <QuizDemo q={c.demo.quizQ} options={QUIZ_OPTIONS} answer={1} right={c.demo.quizRight} wrong={c.demo.quizWrong} />
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="mr-1">{c.demo.reviewDays}</span>
              {[1, 3, 7, 14, 30].map((d) => (
                <span key={d} className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f1e4bf] font-bold text-[#7a5a1c]">{d}</span>
              ))}
            </div>
          </DemoCard>

          {/* 6. AR: điện thoại đặt lên trang in đang chiếu phim */}
          <div className="relative overflow-hidden rounded-3xl bg-[#0d3f3a] p-6 text-white sm:p-8 lg:col-span-6 lg:p-10" style={{ backgroundImage: "radial-gradient(ellipse 60% 90% at 85% 50%, #17685f 0%, transparent 70%)" }}>
            <div className="grid items-center gap-10 md:grid-cols-[1fr_1.1fr]">
              <div>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#dcb461] text-[#2f2108] shadow-md">
                  <ScanLine className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-3xl font-semibold" style={{ fontFamily: SERIF }}>{c.inside[5]?.t}</h3>
                <p className="mt-3 max-w-md text-lg leading-relaxed text-[#d8e8e4]">{c.demo.arCap}</p>
                <ol className="mt-6 space-y-3">
                  {c.demo.arSteps.map((st, k) => (
                    <li key={st} className="flex items-center gap-3 text-[#eef5f3]">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#dcb461] text-sm font-bold text-[#f1d584]">{k + 1}</span>
                      {st}
                    </li>
                  ))}
                </ol>
              </div>
              <div className="relative mx-auto w-full max-w-md pb-6">
                <Image src="/brand/idioms/page-easier.jpg" alt="" width={720} height={888} className="w-[78%] rotate-[-4deg] rounded-sm shadow-2xl" />
                {/* Khung điện thoại: hình cảnh phim đè đúng vị trí tranh */}
                <div className="absolute right-0 top-[18%] w-[48%] rotate-[5deg] rounded-[1.9rem] bg-[#111] p-2 shadow-[0_30px_50px_-12px_rgba(0,0,0,.7)] ring-1 ring-white/15">
                  <div className="relative overflow-hidden rounded-[1.45rem] bg-black">
                    {/* Màn hình = camera nhìn trang sách (phóng to phần tranh), phim chạy đè đúng khung tranh */}
                    <div className="relative aspect-[9/16] overflow-hidden">
                      <Image src="/brand/idioms/page-easier.jpg" alt="" width={720} height={888} className="absolute left-1/2 top-1/2 h-auto w-[205%] max-w-none -translate-x-1/2 -translate-y-[44%] blur-[0.6px] brightness-90" />
                    </div>
                    <Image src="/brand/idioms/film-easier-2.webp" alt="" width={480} height={270} className="absolute left-[6%] top-[38%] h-auto w-[88%] rounded-[3px] shadow-lg ring-1 ring-white/60" />
                    <span className="id-scan absolute left-[3%] top-[35.5%] h-[30%] w-[94%] rounded-md border-2 border-[#f1d584]" aria-hidden />
                    <span className="absolute left-1/2 top-3 h-1.5 w-12 -translate-x-1/2 rounded-full bg-white/25" aria-hidden />
                    <span className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[0.65rem] font-semibold text-white">
                      <Play className="h-3 w-3 fill-current" aria-hidden /> AR
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Các Collection: Collection 1 là kệ bìa lớn, các Collection sau là kệ gáy sách (thầy dặn 08/12: đưa hết các Collection lên) ── */}
      <section className="bg-[#0d3f3a] text-white" style={{ backgroundImage: "radial-gradient(ellipse 70% 60% at 50% 0%, #17685f 0%, transparent 70%)" }}>
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
          <Title light>{c.booksTitle}</Title>
          <p className="mt-4 max-w-2xl text-lg text-[#d8e8e4]">{c.booksSub}</p>
          <CollectionHead label={c.collection} col={first} className="mt-14" />
          <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-3 lg:grid-cols-5">
            {first.books.map((b) => {
              const open = b.n === 1;
              const cover = open ? (
                <Image src="/brand/idioms/book1-cover.jpg" alt={c.bookIntro} width={900} height={1103} className="aspect-[196/241] h-auto w-full rounded-[5px] object-cover" />
              ) : (
                <BookCloth n={b.n} name={b.name} />
              );
              const shell = (
                <div className="relative rounded-md shadow-[0_18px_30px_-10px_rgba(0,0,0,.6)] ring-1 ring-[#dcb461]/50">
                  {cover}
                  {!open && (
                    <span className="absolute -right-2 bottom-[7%] rounded-l-full bg-[#dcb461] px-3 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-[#2f2108] shadow-md">{c.bookSoon}</span>
                  )}
                </div>
              );
              return (
                <li key={b.n}>
                  {open ? (
                    // Bấm bìa Book 1 thì mở sách lật (thầy dặn 07/12), không vào trang khoá
                    <Link href={read} prefetch={false} className="block transition-transform duration-300 hover:-translate-y-2" aria-label={`${c.readBook}: ${c.bookIntro}`}>
                      {shell}
                    </Link>
                  ) : (
                    shell
                  )}
                  <p className="mt-5 text-center text-sm font-semibold text-[#f1d584]" style={{ fontFamily: SERIF }}>
                    Book {b.n}
                    <span className="block text-xs font-normal text-[#cfe3de]">{b.name}</span>
                  </p>
                </li>
              );
            })}
          </ul>
          {/* mặt kệ */}
          <div className="mt-2 h-3 rounded-full bg-gradient-to-b from-[#8a5a2b] to-[#5a3a1a] shadow-[0_10px_20px_rgba(0,0,0,.45)]" aria-hidden />

          <ul className="mt-16 grid gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {rest.map((col) => (
              <li key={col.n}>
                <CollectionHead label={c.collection} col={col} />
                <div className="mt-4 flex h-52 items-end gap-1.5 px-1" aria-label={`${c.collection} ${col.n}: ${col.books.map((b) => `Book ${b.n} ${b.name}`).join(", ")}`}>
                  {col.books.map((b, k) => (
                    <Spine key={b.n} n={b.n} name={b.name} tall={k % 2 === 0} />
                  ))}
                </div>
                <div className="h-2.5 rounded-full bg-gradient-to-b from-[#8a5a2b] to-[#5a3a1a] shadow-[0_8px_16px_rgba(0,0,0,.4)]" aria-hidden />
                <p className="mt-3 text-xs font-bold uppercase tracking-wide text-[#dcb461]">{c.bookSoon}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Học như thế nào: ba bước nối nhau ───────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.stepsTitle}</Title>
        <ol className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          <span className="pointer-events-none absolute left-[16.7%] right-[16.7%] top-7 hidden h-px bg-gradient-to-r from-transparent via-[#b0853a]/60 to-transparent md:block" aria-hidden />
          {c.steps.map((s, i) => (
            <li key={s.t} className="relative text-center">
              <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#0f5e57] text-2xl font-bold text-[#f1d584] shadow-lg shadow-[#0f5e57]/30 ring-4 ring-[#fbf6ea]" style={{ fontFamily: SERIF }}>
                {i + 1}
              </span>
              <h3 className="mt-5 text-2xl font-semibold text-slate-900" style={{ fontFamily: SERIF }}>{s.t}</h3>
              <p className="mx-auto mt-2 max-w-xs leading-relaxed text-slate-600">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Miễn phí và sách giấy ───────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 pb-20 lg:px-6 lg:pb-28">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl border border-[#e0d1a0] bg-white p-8 shadow-sm">
            <Gift className="absolute -right-4 -top-4 h-28 w-28 text-[#0f5e57]/[0.07]" aria-hidden />
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#0f5e57] text-[#f1d584]"><Gift className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-2xl font-semibold text-[#0f5e57]" style={{ fontFamily: SERIF }}>{c.freeTitle}</h3>
            <p className="mt-2 leading-relaxed text-slate-600">{c.freeBody}</p>
          </div>
          <div className="relative overflow-hidden rounded-3xl border border-[#e0d1a0] bg-[#f1e4bf] p-8">
            <Printer className="absolute -right-4 -top-4 h-28 w-28 text-[#7a3a22]/[0.08]" aria-hidden />
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#7a3a22] text-[#f6e2c4]"><Printer className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-2xl font-semibold text-[#7a3a22]" style={{ fontFamily: SERIF }}>{c.paperTitle}</h3>
            <p className="mt-2 leading-relaxed text-slate-700">{c.paperBody}</p>
          </div>
        </div>
      </section>

      {/* ── Lời mời cuối ────────────────────────────────────────────────────── */}
      <section className="bg-[#0d4f49] text-center text-white" style={{ backgroundImage: "radial-gradient(ellipse 60% 100% at 50% 100%, #1b8b78 0%, transparent 70%)" }}>
        <div className="mx-auto max-w-3xl px-4 py-20 lg:py-24">
          <p className="text-4xl font-bold leading-tight sm:text-5xl" style={{ fontFamily: SERIF }}>{c.closing}</p>
          <Link href={start} prefetch={false} className="mt-9 inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-9 py-4 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-white">
            {c.start}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <footer className="bg-[#0a3a36] py-6 text-center text-sm text-[#a9c9c3]">{c.footnote}</footer>
    </div>
  );
}

/**
 * Bìa Book chưa mở: đúng kiểu bìa của sách lật (vải màu riêng từng Book, nền icon mờ, nhãn giấy kem viền vàng),
 * chỉ thiếu tranh vì Book đó chưa có tranh vẽ riêng.
 */
function CollectionHead({ label, col, className = "" }: { label: string; col: IdiomsCollection; className?: string }) {
  return (
    <h3 className={`flex items-baseline gap-3 ${className}`} style={{ fontFamily: SERIF }}>
      <span className="text-2xl font-semibold text-white">
        {label} {col.n}
      </span>
      <span className="text-sm text-[#cfe3de]">
        Books {col.first}–{col.last}
      </span>
    </h3>
  );
}

/** Gáy một Book trên kệ của các Collection sau: màu vải đúng bìa (clothOf), số Book và tên chạy dọc. */
function Spine({ n, name, tall }: { n: number; name: string; tall: boolean }) {
  const t = clothOf(n);
  return (
    <div
      className={`relative flex flex-1 flex-col items-center overflow-hidden rounded-t-[3px] pt-3 shadow-[inset_-6px_0_10px_rgba(0,0,0,.28),inset_3px_0_6px_rgba(255,255,255,.08)] ${tall ? "h-full" : "h-[90%]"}`}
      style={{ backgroundColor: t.dk }}
      title={`Book ${n}: ${name}`}
    >
      <span className="absolute inset-x-0 top-1.5 h-px bg-[#dcb461]/70" aria-hidden />
      <span className="absolute inset-x-0 bottom-2 h-px bg-[#dcb461]/70" aria-hidden />
      <span className="text-lg font-bold leading-none text-[#f1d584]" style={{ fontFamily: SERIF }}>{n}</span>
      <span
        className="mt-3 max-h-[74%] overflow-hidden text-[0.72rem] leading-tight text-[#f7f0de]"
        style={{ fontFamily: SERIF, writingMode: "vertical-rl" }}
      >
        {name}
      </span>
    </div>
  );
}

function BookCloth({ n, name }: { n: number; name: string }) {
  const t = clothOf(n);
  return (
    <div className="relative aspect-[196/241] w-full overflow-hidden rounded-[5px]" style={{ backgroundColor: t.dk }}>
      <span
        className="absolute inset-0 text-[#dcb461] opacity-[0.22] [&>svg]:h-full [&>svg]:w-full"
        aria-hidden
        dangerouslySetInnerHTML={{ __html: coverWall({ number: n }, `cv${n}`) }}
      />
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[9%] bg-gradient-to-r from-black/35 to-transparent" aria-hidden />
      <div
        className="absolute left-[15%] top-[8%] flex h-[69%] w-[70%] flex-col items-center justify-center px-2 text-center"
        style={{ backgroundColor: "#f7f0de", boxShadow: `0 0 0 3px ${t.dk}, 0 0 0 4px #dcb461, 0 0 0 7px ${t.dk}, 0 6px 14px rgba(0,0,0,.4)` }}
      >
        <span className="pointer-events-none absolute inset-[6px] border border-[#b0853a]" aria-hidden />
        <span className="relative text-[0.62rem] uppercase leading-tight tracking-[0.18em]" style={{ fontFamily: SERIF, color: t.ti }}>English Idioms</span>
        <span className="relative my-2 h-px w-8 bg-[#b0853a]" aria-hidden />
        <span className="relative text-4xl font-bold leading-none" style={{ fontFamily: SERIF, color: t.ti }}>{n}</span>
        <span className="relative mt-2 text-[0.68rem] italic leading-tight" style={{ fontFamily: SERIF, color: t.sb }}>{name}</span>
      </div>
    </div>
  );
}

function DemoCard({ i, it, className = "", center = false, children }: { i: number; it?: { t: string; d: string }; className?: string; center?: boolean; children: React.ReactNode }) {
  const Icon = ICONS[i] ?? Palette;
  return (
    <div className={`flex flex-col rounded-3xl bg-white/80 p-6 shadow-[0_10px_30px_-18px_rgba(120,80,20,.35)] ring-1 ring-[#e6d6ad] ${className}`}>
      <div className="mb-5 flex gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0f5e57] text-[#f1d584] shadow-md shadow-[#0f5e57]/25">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h3 className="text-xl font-semibold leading-tight text-slate-900" style={{ fontFamily: SERIF }}>{it?.t}</h3>
          <p className="mt-1 text-[0.95rem] leading-relaxed text-slate-600">{it?.d}</p>
        </div>
      </div>
      <div className={center ? "flex flex-1 flex-col justify-center" : "mt-auto"}>{children}</div>
    </div>
  );
}

function Title({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <div>
      <span className="block h-[3px] w-14 rounded-full bg-[#dcb461]" aria-hidden />
      <h2 className={`mt-4 text-4xl font-bold tracking-tight sm:text-[2.8rem] ${light ? "text-white" : "text-slate-900"}`} style={{ fontFamily: SERIF }}>
        {children}
      </h2>
    </div>
  );
}
