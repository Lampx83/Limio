import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Film, Gift, Headphones, ListChecks, MessagesSquare, Palette, Play, Printer, ScanLine } from "lucide-react";
import { AudioDemo, QuizDemo } from "@/components/IdiomsDemos";
import { ArLiveDemo, MOTION_CSS, Reveal, StatCell } from "@/components/IdiomsMotion";
import IdiomsFamily from "@/components/IdiomsFamily";
import IdiomsShelf from "@/components/IdiomsShelf";
import { LimeSliceIcon } from "@/components/BrandIcons";
import { IDIOMS_COPY, IDIOMS_SLUG, idiomsCollections, type IdiomsLang } from "@/lib/idiomsLanding";
import { IDIOMS_AUTHORS, IDIOMS_TEAM, authorInitials } from "@/lib/idiomsAuthors";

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
/** Câu của thẻ «Check» (How it works): lấy từ cảnh bếp, đúng cảnh trên thẻ «Watch and say» kế bên (thầy 09/12: bớt lặp cảnh bí ngô). */
const QUIZ_LINE = "No biscuits all week? That’s easier said than done, Leo!";
const QUIZ_OPTIONS = ["a piece of cake", "easier said than done", "sleep on it"];

/** Phim của Book 1 ở dải dưới phim mẫu (ảnh film-more-1…4.webp lấy từ ảnh chờ của sách lật: bai602b, bai603d, bai603c, bai604f). */
const MORE_FILMS = ["hit the nail on the head", "long time no see", "break someone’s heart", "make up one’s mind"];

export default function IdiomsLanding({ lang, children }: { lang: IdiomsLang; children?: React.ReactNode }) {
  const c = IDIOMS_COPY[lang];
  const other: IdiomsLang = lang === "en" ? "vi" : "en";
  const start = `/catalog/${IDIOMS_SLUG}`;
  const read = `/read/${IDIOMS_SLUG}`;

  return (
    <div lang={lang} className="min-h-screen bg-[#fbf6ea] text-slate-800" style={{ fontFamily: "var(--font-inter), system-ui, sans-serif", colorScheme: "light" }}>
      <style>{"[data-app-chrome]{display:none !important}@keyframes idScan{0%,100%{opacity:.35;transform:scale(1.04)}50%{opacity:1;transform:scale(1)}}.id-scan{animation:idScan 2.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.id-scan{animation:none}}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}"}</style>
      <style dangerouslySetInnerHTML={{ __html: MOTION_CSS }} />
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
          {/* Chọn ngôn ngữ bằng cờ (thầy 09/12/2026: «thay bằng cờ nhé, nhưng làm tinh tế một chút») */}
          <nav aria-label={c.switchLabel} className="flex items-center gap-0.5 rounded-full bg-black/15 p-1 ring-1 ring-white/20 backdrop-blur-sm">
            {(["en", "vi"] as const).map((l) => {
              const on = l === lang;
              return (
                <Link
                  key={l}
                  href={l === "en" ? "/english-idioms" : "/english-idioms?lang=vi"}
                  hrefLang={l}
                  lang={l}
                  aria-current={on ? "page" : undefined}
                  aria-label={l === "en" ? "English" : "Tiếng Việt"}
                  className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-semibold tracking-wide transition-all duration-300 ${
                    on ? "bg-white/15 text-white shadow-[inset_0_0_0_1px_rgba(241,213,132,.55)]" : "text-white/60 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Flag lang={l} dim={!on} />
                  {l.toUpperCase()}
                </Link>
              );
            })}
          </nav>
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
              <Link href={start} prefetch={false} className="id-cta inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-7 py-3.5 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-white">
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
            <div className="id-glow absolute -inset-6 rounded-full bg-[#dcb461]/15 blur-3xl" aria-hidden />
            <div className="id-float relative [--id-rot:0deg] lg:[--id-rot:2deg]">
            <Image
              src="/brand/idioms/book1-cover.jpg"
              alt="English Idioms, Book 1: the cover: a girl and her grandfather reading a book under an apple tree"
              width={900}
              height={1110}
              priority
              className="relative h-auto w-full rounded-md shadow-2xl shadow-black/60 ring-1 ring-[#dcb461]/60"
            />
            </div>
            <figure className="id-float-slow absolute -bottom-8 -left-6 hidden w-36 rounded-lg [--id-rot:-6deg] bg-[#fbf6ea] p-1.5 pb-5 shadow-xl shadow-black/40 sm:block lg:-left-14 lg:w-44">
              <Image src={`/brand/idioms/taste-${c.taste[0]!.img}.webp`} alt="" width={800} height={446} className="h-auto w-full rounded" />
              <figcaption className="absolute inset-x-0 bottom-1 text-center text-[0.68rem] italic text-slate-600" style={{ fontFamily: SERIF }}>{c.taste[0]!.idiom}</figcaption>
            </figure>
            <figure className="id-float absolute -right-4 top-10 hidden w-32 rounded-lg [--id-rot:6deg] [animation-delay:-2s] bg-[#fbf6ea] p-1.5 pb-5 shadow-xl shadow-black/40 sm:block lg:-right-12 lg:w-40">
              <Image src={`/brand/idioms/taste-${c.taste[1]!.img}.webp`} alt="" width={800} height={446} className="h-auto w-full rounded" />
              <figcaption className="absolute inset-x-0 bottom-1 text-center text-[0.68rem] italic text-slate-600" style={{ fontFamily: SERIF }}>{c.taste[1]!.idiom}</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ── Dải số liệu nổi lên giữa hero và phần sau ───────────────────────── */}
      <div className="relative z-10 mx-auto -mt-14 max-w-4xl px-4 lg:px-6">
        <dl className="grid grid-cols-3 divide-x divide-[#e9dcb8] rounded-2xl border border-[#e9dcb8] bg-white shadow-xl shadow-[#0d4f49]/10 transition duration-300 ease-out motion-safe:hover:-translate-y-1 hover:shadow-2xl hover:shadow-[#0d4f49]/20">
          {c.stats.map((st) => <StatCell key={st.label} value={st.n} label={st.label} fontFamily={SERIF} />)}
        </dl>
      </div>

      {/* ── Nếm thử: sáu bức tranh trong khung vòm ──────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.tasteTitle}</Title>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.tasteSub}</p>
        <Reveal as="ul" className="mt-14 grid grid-cols-2 gap-x-5 gap-y-12 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-4">
          {c.taste.map((it, i) => (
            <li key={it.img} className={i % 2 ? "lg:translate-y-8" : ""}>
              <div className="id-r group">
              <div className={`${ARCH} id-zoom id-lift overflow-hidden bg-[#fbf3dc] shadow-lg shadow-[#b0853a]/20 ring-1 ring-[#b0853a]/40 ring-offset-4 ring-offset-[#fbf6ea]`}>
                <Image src={`/brand/idioms/taste-${it.img}.webp`} alt={it.idiom} width={800} height={446} className="aspect-[3/4] h-auto w-full object-cover" />
              </div>
              <p className="mt-5 text-center text-lg font-semibold leading-snug text-slate-900" style={{ fontFamily: SERIF }}>{it.idiom}</p>
              <p className="mt-1 text-center text-sm leading-snug text-slate-500">{it.mean}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </section>

      {/* ── Nhà Rosie ───────────────────────────────────────────────────────── */}
      <section className="bg-[#f1e4bf]" style={{ backgroundImage: "radial-gradient(circle at 12% 0%, #f8eecf 0%, transparent 45%)" }}>
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-24">
          <Title>{c.familyTitle}</Title>
          <p className="mt-4 max-w-2xl text-lg text-slate-700">{c.familySub}</p>
          <IdiomsFamily family={c.family} ui={c.familyUi} serif={SERIF} />
        </div>
      </section>

      {/* ── Trong một Book có gì: mỗi ô là một demo thật của cùng thành ngữ «easier said than done» (bài 602a) ── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.insideTitle}</Title>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.insideSub}</p>
        <Reveal className="mt-14 grid gap-5 lg:grid-cols-6">
          {/* 1. Tranh: một trang thật của sách */}
          <DemoCard i={0} it={c.inside[0]} className="lg:col-span-2" center>
            <figure className="mx-auto max-w-[21rem] rotate-[-1.5deg] rounded-md bg-white p-1.5 shadow-[0_18px_34px_-14px_rgba(80,50,10,.45)] ring-1 ring-[#d9c58f]">
              <Image src="/brand/idioms/page-easier.jpg" alt={`${DEMO_IDIOM}: ${c.demo.pictureCap}`} width={720} height={888} className="h-auto w-full rounded-sm" />
            </figure>
            <p className="mt-4 text-center text-sm italic text-slate-500">{c.demo.pictureCap}</p>
          </DemoCard>

          {/* 2. Phim và bài hát: video lớn là bài hát cuối Book 1 (thầy 08/12: «bài hát cho vào đây cũng ổn», thay phim bí ngô đã lặp
              ở tranh, audio và AR), dải dưới là bốn phim khác của Book 1. Bản 720p nhẹ của book1-song.mp4 trên máy 232. */}
          <DemoCard i={1} it={c.inside[1]} className="lg:col-span-4">
            <div className="overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-black/10">
              <video
                className="aspect-video h-auto w-full"
                src="/brand/idioms/song-book1.mp4"
                poster="/brand/idioms/song-book1.jpg"
                controls
                playsInline
                preload="none"
                aria-label={c.demo.filmCap}
              />
            </div>
            <p className="mt-3 text-sm text-slate-500">{c.demo.filmCap}</p>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[#a8803a]">{c.demo.scenes}</p>
            {/* Bốn phim khác của Book 1, mỗi phim một nhóm nhân vật (thầy 09/12: ông nông dân và bí ngô đã lặp nhiều, nên nhiều nhân vật hơn) */}
            <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {MORE_FILMS.map((idiom, n) => (
                <li key={idiom} className="group/film relative overflow-hidden rounded-lg ring-1 ring-[#d9c58f]">
                  <Image src={`/brand/idioms/film-more-${n + 1}.webp`} alt="" width={640} height={360} className="aspect-video h-auto w-full object-cover transition-transform duration-500 motion-safe:group-hover/film:scale-105" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1 pt-4 text-[0.7rem] italic leading-tight text-white" style={{ fontFamily: SERIF }}>{idiom}</span>
                </li>
              ))}
            </ul>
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
          <div className="id-r relative overflow-hidden rounded-3xl bg-[#0d3f3a] p-6 text-white sm:p-8 lg:col-span-6 lg:p-10" style={{ backgroundImage: "radial-gradient(ellipse 60% 90% at 85% 50%, #17685f 0%, transparent 70%)" }}>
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
              <ArLiveDemo pageAlt={`${DEMO_IDIOM}: ${c.demo.pictureCap}`} liveLabel={c.demo.arLive} />
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Các Collection: kệ sách sáng, sách 3D, chọn Collection bằng hàng nút (thầy dặn 08/12: đưa hết các Collection lên, làm như kệ Apple Books) ── */}
      <section className="overflow-hidden bg-[#f4ecd9]" style={{ backgroundImage: "radial-gradient(ellipse 80% 70% at 50% 0%, #fffdf7 0%, transparent 70%)" }}>
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
          <Title>{c.booksTitle}</Title>
          <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.booksSub}</p>
          <div className="mt-10">
            <IdiomsShelf collections={idiomsCollections()} read={read} copy={{ collection: c.collection, books: "Books", soon: c.bookSoon, readBook: c.readBook, bookIntro: c.bookIntro }} />
          </div>
        </div>
      </section>

      {/* ── Học như thế nào: mỗi bước một hình thật của khoá (thầy chê bản số to giữa trang trên điện thoại, 08/12) ── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.stepsTitle}</Title>
        <Reveal as="ol" step={120} className="relative mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
          {c.steps.map((s, i) => (
            <li key={s.t} className="id-r group relative">
              <div className="id-lift relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#f1e4bf] shadow-[0_18px_40px_-22px_rgba(80,50,10,.55)] ring-1 ring-[#e3d3a6]">
                <StepVisual i={i} />
              </div>
              <div className="mt-5 flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0f5e57] text-xl font-bold text-[#f1d584] shadow-md shadow-[#0f5e57]/25" style={{ fontFamily: SERIF }}>
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-2xl font-semibold leading-tight text-slate-900" style={{ fontFamily: SERIF }}>{s.t}</h3>
                  <p className="mt-1.5 leading-relaxed text-slate-600">{s.d}</p>
                </div>
              </div>
            </li>
          ))}
        </Reveal>
      </section>

      {/* ── Nhóm tác giả (thầy 08/12/2026): tên nhóm giữ đúng chữ thầy chốt; huy hiệu chữ lồng thay ảnh vì chưa có ảnh được duyệt ── */}
      <section className="border-t border-[#e7dcc0] bg-[#fbf7ec]">
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-24">
          <Title>{c.authorsTitle}</Title>
          <p className="mt-3 text-xl italic text-[#a8803a]" style={{ fontFamily: SERIF }}>{IDIOMS_TEAM}</p>
          <p className="mt-3 max-w-2xl text-lg text-slate-600">{c.authorsSub}</p>
          <Reveal as="ul" step={90} className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {IDIOMS_AUTHORS.map((author) => {
              const a = author[lang];
              return (
                <li key={a.name} className="id-r flex flex-col">
                  <div
                    aria-hidden
                    className="flex h-20 w-[4.25rem] items-center justify-center rounded-t-full rounded-b-md bg-[#0f5e57] text-xl text-[#f1d584] shadow-[0_0_0_3px_#fbf7ec,0_0_0_4px_#b0853a]"
                    style={{ fontFamily: SERIF }}
                  >
                    {authorInitials(a.name)}
                  </div>
                  <h3 className="mt-5 text-2xl font-semibold leading-tight text-slate-900" style={{ fontFamily: SERIF }}>
                    {a.title ? `${a.title} ` : ""}{a.name}
                  </h3>
                  {a.role && <p className="mt-1 italic text-[#9d3a24]">{a.role}</p>}
                  <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-800">{a.unit}</p>
                  {a.degree && <p className="mt-2 text-sm leading-relaxed text-slate-500">{a.degree}</p>}
                  {a.focus && (
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      <span className="font-semibold text-[#0f5e57]">{c.research}:</span> {a.focus}
                    </p>
                  )}
                </li>
              );
            })}
          </Reveal>
        </div>
      </section>

      {/* ── Lời mời cuối: Rosie giới thiệu, miễn phí online, chỉ trả tiền sách giấy (thầy 09/12/2026: «design thêm, đẹp và tinh tế,
           tạo riêng 1 ảnh Rosie giới thiệu và đưa vào»). Ảnh Rosie trong khung vòm như chân dung nhà Rosie ở trên. ── */}
      <section className="relative overflow-hidden bg-[#0d4f49] text-white" style={{ backgroundImage: "radial-gradient(ellipse 55% 90% at 20% 100%, #1b8b78 0%, transparent 70%), radial-gradient(ellipse 40% 60% at 95% 0%, #0a3a36 0%, transparent 70%)" }}>
        <div className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 1px, transparent 1px 22px)" }} aria-hidden />
        <Reveal className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 py-20 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16 lg:px-6 lg:py-28">
          <figure className="id-r relative mx-auto w-full max-w-[17rem] lg:max-w-[20rem]">
            <div className="id-glow absolute -inset-8 rounded-full bg-[#dcb461]/15 blur-3xl" aria-hidden />
            <div className={`${ARCH} id-zoom relative overflow-hidden bg-[#fbf6ea] ring-1 ring-[#dcb461]/70 ring-offset-[6px] ring-offset-[#0d4f49]`}>
              <Image src="/brand/idioms/family-rosie.jpg" alt={c.rosieAlt} width={480} height={600} sizes="(min-width: 1024px) 20rem, 17rem" className="aspect-[4/5] h-auto w-full object-cover object-top" />
            </div>
            <figcaption className="id-float absolute -right-3 -top-6 max-w-[13rem] rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-[0.95rem] leading-snug text-slate-800 shadow-xl shadow-black/30 sm:-right-24 lg:-right-32" style={{ fontFamily: SERIF }}>
              {c.rosieHi}
            </figcaption>
          </figure>

          <div className="id-r text-center lg:text-left">
            <p className="text-4xl font-bold leading-tight sm:text-5xl" style={{ fontFamily: SERIF }}>{c.closing}</p>
            <dl className="mt-10 divide-y divide-white/15 border-y border-white/15 text-left">
              {[
                { Icon: Gift, t: c.freeTitle, d: c.freeBody },
                { Icon: Printer, t: c.paperTitle, d: c.paperBody },
              ].map(({ Icon, t, d }) => (
                <div key={t} className="group flex gap-4 py-5">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dcb461]/15 text-[#f1d584] ring-1 ring-[#dcb461]/40 transition-colors duration-300 group-hover:bg-[#dcb461] group-hover:text-[#2f2108]">
                    <Icon className="h-[1.1rem] w-[1.1rem]" aria-hidden />
                  </span>
                  <div>
                    <dt className="text-xl font-semibold text-[#f1d584]" style={{ fontFamily: SERIF }}>{t}</dt>
                    <dd className="mt-1 leading-relaxed text-[#d8e8e4]">{d}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <Link href={start} prefetch={false} className="id-cta inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-8 py-4 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-white">
                {c.start}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href={read} prefetch={false} className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-4 text-sm font-bold text-white transition-colors hover:bg-white/10">
                <BookOpen className="h-4 w-4" aria-hidden />
                {c.readBook}
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="bg-[#0a3a36] py-6 text-center text-sm text-[#a9c9c3]">{c.footnote}</footer>
    </div>
  );
}

/** Cờ tròn nhỏ của ngôn ngữ (vẽ SVG, không dùng emoji vì Windows không hiện cờ emoji). Khoá dạy tiếng Anh Mỹ nên tiếng Anh là cờ Mỹ. */
function Flag({ lang, dim }: { lang: "en" | "vi"; dim?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-5 w-5 shrink-0 rounded-full ring-1 ring-white/40 transition-[filter] duration-300 ${dim ? "saturate-[.45]" : ""}`} aria-hidden>
      <defs>
        <clipPath id={`flag-${lang}`}><circle cx="10" cy="10" r="10" /></clipPath>
      </defs>
      {lang === "vi" ? (
        <g clipPath={`url(#flag-${lang})`}>
          <rect width="20" height="20" fill="#da251d" />
          <path d="M10 4.6l1.27 3.9h4.1l-3.32 2.41 1.27 3.9L10 12.4l-3.32 2.41 1.27-3.9-3.32-2.41h4.1z" fill="#ffcd00" />
        </g>
      ) : (
        <g clipPath={`url(#flag-${lang})`}>
          <rect width="20" height="20" fill="#fff" />
          {[0, 2, 4, 6, 8, 10, 12].map((k) => (
            <rect key={k} y={k * 1.54} width="20" height="1.54" fill="#b22234" />
          ))}
          <rect width="9.5" height="10.8" fill="#3c3b6e" />
          {[[2, 2], [5, 2], [8, 2], [3.5, 4.3], [6.5, 4.3], [2, 6.6], [5, 6.6], [8, 6.6], [3.5, 8.9], [6.5, 8.9]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x! - 0.4} cy={y! - 0.3} r="0.55" fill="#fff" />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Hình của từng bước «How it works»: trang sách thật, khung phim thật có nút phát, và một câu quiz đã chọn đúng. */
function StepVisual({ i }: { i: number }) {
  // Bước 1 quảng bá AR (thầy 09/12: trang sách ở đây trùng ảnh phim bước 2, «thay bằng quảng cáo thực tại ảo tăng cường»):
  // trang có tranh mực + dấu AR, điện thoại giơ lên thì tranh thành phim.
  if (i === 0)
    return (
      <div className="absolute inset-0" aria-hidden style={{ backgroundImage: "radial-gradient(circle at 20% 15%, #fbf3dc 0%, transparent 60%)" }}>
        <div className="absolute left-[5%] top-[7%] w-[60%] -rotate-3 transition-transform duration-700 group-hover:-rotate-1">
          <Image src="/brand/idioms/page-easier-ar.jpg" alt="" width={720} height={888} sizes="(min-width: 768px) 20vw, 60vw" className="h-auto w-full rounded-sm shadow-xl" />
          <span className="id-scan absolute left-[19%] top-[5%] h-[29%] w-[62%] rounded-md border-2 border-[#dcb461]" />
        </div>
        <ArPhone className="absolute right-[7%] top-[7%] w-[33%] rotate-[6deg] transition-transform duration-700 group-hover:rotate-[3deg] group-hover:-translate-y-1" small />
      </div>
    );
  if (i === 1)
    return (
      <>
        <Image src="/brand/idioms/film-easier-poster-kitchen.jpg" alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
        <span className="absolute inset-0 bg-black/10" aria-hidden />
        <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#0f5e57] shadow-xl" aria-hidden>
          <Play className="ml-0.5 h-6 w-6" />
        </span>
      </>
    );
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-2 bg-[#fbf6ea] p-5" aria-hidden style={{ backgroundImage: "radial-gradient(circle at 90% 0%, #f1e4bf 0%, transparent 55%)" }}>
      <p className="text-sm leading-snug text-slate-700" style={{ fontFamily: SERIF }}>
        {QUIZ_LINE.split(DEMO_IDIOM)[0]}
        <span className="rounded bg-[#f1e4bf] px-1.5 italic text-[#7a5a1e]">______</span>
        {QUIZ_LINE.split(DEMO_IDIOM)[1]}
      </p>
      {QUIZ_OPTIONS.map((o) => {
        const ok = o === DEMO_IDIOM;
        return (
          <span key={o} className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-sm italic ring-1 ${ok ? "bg-emerald-50 text-emerald-900 ring-emerald-400" : "bg-white text-slate-500 ring-[#e8dcb8]"}`}>
            {o}
            {ok && <span className="not-italic text-emerald-600">✓</span>}
          </span>
        );
      })}
    </div>
  );
}

/** Điện thoại đang quét trang sách có tranh mực: màn hình là camera nhìn trang (cắt từ trang thật), phim chạy đè đúng chỗ tranh. */
function ArPhone({ className = "", small = false }: { className?: string; small?: boolean }) {
  return (
    <div className={`rounded-[1.9rem] bg-[#111] shadow-[0_30px_50px_-12px_rgba(0,0,0,.7)] ring-1 ring-white/15 ${small ? "rounded-[1.1rem] p-1" : "p-2"} ${className}`}>
      <div className={`relative overflow-hidden bg-black ${small ? "rounded-[0.85rem]" : "rounded-[1.45rem]"}`}>
        <div className="relative aspect-[540/959] overflow-hidden">
          <Image src="/brand/idioms/ar-camera-easier.jpg" alt="" fill sizes="220px" className="object-cover brightness-90" />
          <Image src="/brand/idioms/film-easier-ar.webp" alt="" width={480} height={270} className="absolute left-[9.1%] top-[7.3%] h-auto w-[84%] rounded-[2px] shadow-lg ring-1 ring-white/60" />
          <span className="id-scan absolute left-[6.5%] top-[5.6%] h-[30%] w-[89%] rounded-md border-2 border-[#f1d584]" aria-hidden />
        </div>
        {!small && <span className="absolute left-1/2 top-3 h-1.5 w-12 -translate-x-1/2 rounded-full bg-white/25" aria-hidden />}
        <span className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 font-semibold text-white ${small ? "bottom-2 px-2 py-0.5 text-[0.55rem]" : "bottom-4 px-3 py-1 text-[0.65rem]"}`}>
          <Play className={small ? "h-2.5 w-2.5 fill-current" : "h-3 w-3 fill-current"} aria-hidden /> AR
        </span>
      </div>
    </div>
  );
}

function DemoCard({ i, it, className = "", center = false, children }: { i: number; it?: { t: string; d: string }; className?: string; center?: boolean; children: React.ReactNode }) {
  const Icon = ICONS[i] ?? Palette;
  return (
    <div className={`id-r id-lift flex flex-col rounded-3xl bg-white/80 p-6 shadow-[0_10px_30px_-18px_rgba(120,80,20,.35)] ring-1 ring-[#e6d6ad] ${className}`}>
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
