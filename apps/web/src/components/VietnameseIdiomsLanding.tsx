import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Film, ListChecks, MessagesSquare, Palette } from "lucide-react";
import { QuizDemo } from "@/components/IdiomsDemos";
import { MOTION_CSS, Reveal, StatCell } from "@/components/IdiomsMotion";
import { LimeSliceIcon } from "@/components/BrandIcons";
import { VI_IDIOMS_COPY as c, VI_IDIOMS_SLUG } from "@/lib/vietnameseIdiomsLanding";

/**
 * Trang giới thiệu khoá Vietnamese Idioms (/vietnamese-idioms), cùng khuôn với trang English Idioms: hero lục đậm với bìa sách,
 * dải số liệu nổi, gia đình nhân vật, «Trong một Book có gì» (tranh, phim, truyện, đoán nghĩa), năm bài, nếm thử sáu bức tranh
 * trong khung vòm, lời mời cuối. Server component, không gọi DB; ảnh ở public/brand/vi-idioms.
 */
const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif";
const ICONS = [Palette, Film, MessagesSquare, ListChecks];
const ARCH = "rounded-t-[999px] rounded-b-2xl";
const IMG = "/brand/vi-idioms";

export default function VietnameseIdiomsLanding({ children }: { children?: React.ReactNode }) {
  const start = `/catalog/${VI_IDIOMS_SLUG}`;

  return (
    <div lang="vi" className="min-h-screen bg-[#fbf6ea] text-slate-800" style={{ fontFamily: "var(--font-inter), system-ui, sans-serif", colorScheme: "light" }}>
      <style>{"[data-app-chrome]{display:none !important}@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}"}</style>
      <style dangerouslySetInnerHTML={{ __html: MOTION_CSS }} />
      {children}

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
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
          <Link href="/english-idioms" className="rounded-full bg-black/15 px-4 py-1.5 text-xs font-semibold tracking-wide text-white/80 ring-1 ring-white/20 backdrop-blur-sm transition-colors hover:bg-white/10 hover:text-white">
            English Idioms →
          </Link>
        </header>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-28 pt-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-6 lg:pb-36 lg:pt-10">
          <div className="motion-safe:animate-fade-in-up">
            <p className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.16em] text-[#ecdcb0]">
              <span className="h-px w-10 bg-[#dcb461]" aria-hidden />
              {c.eyebrow}
            </p>
            <h1 className="mt-6 text-[2.6rem] font-bold leading-[1.08] tracking-tight sm:text-6xl lg:text-[4.2rem]" style={{ fontFamily: SERIF }}>
              {c.heroLead} <span className="italic text-[#f1d584]">{c.heroAccent}</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-[#e3efec]">{c.intro}</p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href={start} prefetch={false} className="id-cta inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-7 py-3.5 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-white">
                {c.start}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>

          {/* Bìa Book 1 với hai bức tranh «rơi» ra ngoài */}
          <div className="relative mx-auto w-full max-w-[21rem] lg:max-w-[26rem]">
            <div className="id-glow absolute -inset-6 rounded-full bg-[#dcb461]/15 blur-3xl" aria-hidden />
            <div className="id-float relative [--id-rot:0deg] lg:[--id-rot:2deg]">
              <Image
                src={`${IMG}/cover.jpg`}
                alt="Vietnamese Idioms, Book 1: bìa sách, Bống và ông nội trong bếp quán phở"
                width={900}
                height={1110}
                priority
                className="relative h-auto w-full rounded-md shadow-2xl shadow-black/60 ring-1 ring-[#dcb461]/60"
              />
            </div>
            <figure className="id-float-slow absolute -bottom-8 -left-6 hidden w-36 rounded-lg [--id-rot:-6deg] bg-[#fbf6ea] p-1.5 pb-5 shadow-xl shadow-black/40 sm:block lg:-left-14 lg:w-44">
              <Image src={`${IMG}/taste-${c.taste[0]!.img}.webp`} alt="" width={800} height={450} className="h-auto w-full rounded" />
              <figcaption className="absolute inset-x-0 bottom-1 text-center text-[0.68rem] italic text-slate-600" style={{ fontFamily: SERIF }}>{c.taste[0]!.idiom}</figcaption>
            </figure>
            <figure className="id-float absolute -right-4 top-10 hidden w-32 rounded-lg [--id-rot:6deg] [animation-delay:-2s] bg-[#fbf6ea] p-1.5 pb-5 shadow-xl shadow-black/40 sm:block lg:-right-12 lg:w-40">
              <Image src={`${IMG}/taste-${c.taste[5]!.img}.webp`} alt="" width={800} height={450} className="h-auto w-full rounded" />
              <figcaption className="absolute inset-x-0 bottom-1 text-center text-[0.68rem] italic text-slate-600" style={{ fontFamily: SERIF }}>{c.taste[5]!.idiom}</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* ── Dải số liệu ──────────────────────────────────────────────────────── */}
      <div className="relative z-10 mx-auto -mt-14 max-w-4xl px-4 lg:px-6">
        <dl className="grid grid-cols-3 divide-x divide-[#e9dcb8] rounded-2xl border border-[#e9dcb8] bg-white shadow-xl shadow-[#0d4f49]/10 transition duration-300 ease-out motion-safe:hover:-translate-y-1 hover:shadow-2xl hover:shadow-[#0d4f49]/20">
          {c.stats.map((st) => <StatCell key={st.label} value={st.n} label={st.label} fontFamily={SERIF} />)}
        </dl>
      </div>

      {/* ── Gia đình Bống ────────────────────────────────────────────────────── */}
      <section className="bg-[#f1e4bf]" style={{ backgroundImage: "radial-gradient(circle at 12% 0%, #f8eecf 0%, transparent 45%)" }}>
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-24">
          <Title>{c.familyTitle}</Title>
          <p className="mt-4 max-w-2xl text-lg text-slate-700">{c.familySub}</p>
          <Reveal as="ul" className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
            {c.family.map((m) => (
              <li key={m.img} className="id-r id-lift text-center">
                <div className={`${ARCH} id-zoom mx-auto max-w-[14rem] overflow-hidden bg-[#fbf3dc] shadow-lg shadow-[#b0853a]/20 ring-1 ring-[#b0853a]/40 ring-offset-4 ring-offset-[#f1e4bf]`}>
                  <Image src={`${IMG}/family-${m.img}.webp`} alt={`${m.name}, ${m.age}`} width={720} height={960} className="aspect-[3/4] h-auto w-full object-cover object-top" />
                </div>
                <p className="mt-5 text-xl font-semibold text-slate-900" style={{ fontFamily: SERIF }}>
                  {m.name} <span className="text-sm font-normal text-slate-500">· {m.age}</span>
                </p>
                <p className="mx-auto mt-1 max-w-[14rem] text-sm leading-snug text-slate-600">{m.role}</p>
                {m.says && <p className="mt-2 text-sm italic text-[#0f5e57]">“{m.says}”</p>}
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ── Trong một Book có gì ─────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.insideTitle}</Title>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.insideSub}</p>
        <Reveal className="mt-14 grid gap-5 lg:grid-cols-6">
          {/* Phim: video lớn + dải bốn cảnh */}
          <DemoCard i={1} it={c.inside[1]} className="lg:col-span-4">
            <div className="overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-black/10">
              <video className="aspect-video h-auto w-full" src={`${IMG}/film-an-khong-ngoi-roi.mp4`} poster={`${IMG}/film-an-khong-ngoi-roi.jpg`} controls playsInline preload="none" aria-label={c.demo.filmCap} />
            </div>
            <p className="mt-3 text-sm text-slate-500">{c.demo.filmCap}</p>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[#a8803a]">{c.demo.scenes}</p>
            <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {c.moreFilms.map((f) => (
                <li key={f.img} className="group/film relative overflow-hidden rounded-lg ring-1 ring-[#d9c58f]">
                  <Image src={`${IMG}/film-more-${f.img}.webp`} alt="" width={640} height={360} className="aspect-video h-auto w-full object-cover transition-transform duration-500 motion-safe:group-hover/film:scale-105" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pb-1 pt-4 text-[0.7rem] italic leading-tight text-white" style={{ fontFamily: SERIF }}>{f.idiom}</span>
                </li>
              ))}
            </ul>
          </DemoCard>

          {/* Tranh */}
          <DemoCard i={0} it={c.inside[0]} className="lg:col-span-2" center>
            <figure className="mx-auto max-w-[21rem] rotate-[-1.5deg] rounded-md bg-white p-1.5 shadow-[0_18px_34px_-14px_rgba(80,50,10,.45)] ring-1 ring-[#d9c58f]">
              <Image src={`${IMG}/taste-${c.taste[5]!.img}.webp`} alt={c.taste[5]!.idiom} width={800} height={450} className="h-auto w-full rounded-sm" />
            </figure>
            <p className="mt-4 text-center text-sm italic text-slate-500">{c.taste[5]!.idiom}: {c.taste[5]!.en}</p>
          </DemoCard>

          {/* Truyện và nói thử */}
          <DemoCard i={2} it={c.inside[2]} className="lg:col-span-3" fill>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a8803a]">{c.demo.storyLabel}</p>
            <blockquote className="mt-2 rounded-2xl bg-[#f6eedb] p-5 text-lg leading-relaxed text-slate-800 ring-1 ring-[#e6d6ad]" style={{ fontFamily: SERIF }}>
              {c.demo.story}
            </blockquote>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[#a8803a]">{c.demo.speakLabel}</p>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-slate-600">{c.demo.speak}</p>
          </DemoCard>

          {/* Đoán nghĩa */}
          <DemoCard i={3} it={c.inside[3]} className="lg:col-span-3">
            <QuizDemo q={c.demo.quizQ} options={c.demo.quizOptions} answer={0} right={c.demo.quizRight} wrong={c.demo.quizWrong} />
          </DemoCard>
        </Reveal>
      </section>

      {/* ── Năm bài ──────────────────────────────────────────────────────────── */}
      <section className="overflow-hidden bg-[#f4ecd9]" style={{ backgroundImage: "radial-gradient(ellipse 80% 70% at 50% 0%, #fffdf7 0%, transparent 70%)" }}>
        <div className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
          <Title>{c.lessonsTitle}</Title>
          <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.lessonsSub}</p>
          <Reveal as="ol" className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {c.lessons.map((l) => (
              <li key={l.n} className="id-r id-lift rounded-2xl bg-white/80 p-5 shadow-[0_10px_30px_-18px_rgba(120,80,20,.35)] ring-1 ring-[#e6d6ad]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0f5e57] text-lg font-bold text-[#f1d584]" style={{ fontFamily: SERIF }}>{l.n}</span>
                <p className="mt-4 text-xl font-semibold leading-tight text-slate-900" style={{ fontFamily: SERIF }}>{l.t}</p>
                <p className="mt-2 text-sm leading-snug text-slate-600">{l.d}</p>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ── Nếm thử: sáu bức tranh trong khung vòm ───────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:px-6 lg:py-28">
        <Title>{c.tasteTitle}</Title>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">{c.tasteSub}</p>
        <Reveal as="ul" className="mt-14 grid grid-cols-2 gap-x-5 gap-y-12 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-4">
          {c.taste.map((it, i) => (
            <li key={it.img} className={i % 2 ? "lg:translate-y-8" : ""}>
              <div className="id-r group">
                <div className={`${ARCH} id-zoom id-lift overflow-hidden bg-[#fbf3dc] shadow-lg shadow-[#b0853a]/20 ring-1 ring-[#b0853a]/40 ring-offset-4 ring-offset-[#fbf6ea]`}>
                  <Image src={`${IMG}/taste-${it.img}.webp`} alt={it.idiom} width={800} height={450} className="aspect-[3/4] h-auto w-full object-cover" />
                </div>
                <p className="mt-5 text-center text-lg font-semibold leading-snug text-slate-900" style={{ fontFamily: SERIF }}>{it.idiom}</p>
                <p className="mt-1 text-center text-sm leading-snug text-slate-500">{it.mean}</p>
                <p className="mt-1 text-center text-xs italic leading-snug text-slate-400">{it.en}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </section>

      {/* ── Lời mời cuối ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-[#0d4f49] text-white" style={{ backgroundImage: "radial-gradient(ellipse 55% 90% at 20% 100%, #1b8b78 0%, transparent 70%), radial-gradient(ellipse 40% 60% at 95% 0%, #0a3a36 0%, transparent 70%)" }}>
        <div className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 1px, transparent 1px 22px)" }} aria-hidden />
        <Reveal className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16 lg:px-6 lg:py-28">
          <figure className="id-r relative mx-auto w-full max-w-[16rem] lg:max-w-[20rem]">
            <div className={`${ARCH} id-float overflow-hidden bg-[#fbf3dc] shadow-2xl shadow-black/40 ring-1 ring-[#dcb461]/60 ring-offset-4 ring-offset-[#0d4f49]`}>
              <Image src={`${IMG}/family-bong.webp`} alt="Bống, nhân vật chính của Book 1" width={720} height={960} className="aspect-[3/4] h-auto w-full object-cover object-top" />
            </div>
          </figure>
          <div className="id-r text-center lg:text-left">
            <p className="text-4xl font-bold leading-tight sm:text-5xl" style={{ fontFamily: SERIF }}>{c.closing}</p>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#d8e8e4]">{c.closingBody}</p>
            <div className="mt-6 flex items-start gap-3 rounded-2xl bg-white/5 p-4 text-left ring-1 ring-white/15">
              <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-[#f1d584]" aria-hidden />
              <div>
                <p className="text-lg font-semibold text-[#f1d584]" style={{ fontFamily: SERIF }}>{c.nextTitle}</p>
                <p className="mt-1 leading-relaxed text-[#d8e8e4]">{c.nextBody}</p>
              </div>
            </div>
            <div className="mt-9 flex justify-center lg:justify-start">
              <Link href={start} prefetch={false} className="id-cta inline-flex items-center gap-2 rounded-full bg-[#dcb461] px-8 py-4 text-sm font-bold text-[#2f2108] shadow-lg shadow-black/25 transition-all hover:-translate-y-0.5 hover:bg-white">
                {c.start}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="bg-[#0a3a36] py-6 text-center text-sm text-[#a9c9c3]">{c.footnote}</footer>
    </div>
  );
}

function DemoCard({ i, it, className = "", center = false, fill = false, children }: { i: number; it?: { t: string; d: string }; className?: string; center?: boolean; fill?: boolean; children: React.ReactNode }) {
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
      <div className={center ? "flex flex-1 flex-col justify-center" : fill ? "flex flex-1 flex-col" : "mt-auto"}>{children}</div>
    </div>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <span className="block h-[3px] w-14 rounded-full bg-[#dcb461]" aria-hidden />
      <h2 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-[2.8rem]" style={{ fontFamily: SERIF }}>{children}</h2>
    </div>
  );
}
