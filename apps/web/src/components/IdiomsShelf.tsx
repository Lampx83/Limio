"use client";

import Image from "next/image";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { clothOf, coverWall } from "@/lib/idiomsCover";
import type { IdiomsCollection } from "@/lib/idiomsLanding";

/**
 * Kệ các Collection trên /english-idioms. Bản đầu (nền lục tối, gáy sách phẳng) thầy chê «tối quá, không có hiệu ứng, nhìn quê»
 * và dặn tham khảo kệ sách Apple Books / Amazon (08/12/2026). Bản này: nền sáng, mỗi Book là một cuốn sách 3D đứng nghiêng
 * (thấy gáy), rê chuột thì sách quay thẳng ra và nhấc lên, có vệt sáng lướt qua bìa; chọn Collection bằng hàng nút, đổi Collection
 * thì sách mới lần lượt trồi lên kệ. Trên điện thoại kệ cuộn ngang.
 */

const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif";
/** Độ dày sách (px): gáy và khối giấy. */
const T = 26;

export type ShelfCopy = { collection: string; books: string; soon: string; readBook: string; bookIntro: string };

export default function IdiomsShelf({ collections, read, copy }: { collections: IdiomsCollection[]; read: string; copy: ShelfCopy }) {
  const [active, setActive] = useState(0);
  const col = collections[active]!;

  return (
    <div>
      {/* dangerouslySetInnerHTML: chữ «>» trong CSS bị escape khi render server, làm lệch hydrate */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div role="tablist" aria-label={copy.collection} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
        {collections.map((cl, i) => {
          const on = i === active;
          return (
            <button
              key={cl.n}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="idioms-shelf"
              onClick={() => setActive(i)}
              className={`shrink-0 rounded-full px-5 py-2.5 text-left transition-all duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5e57] ${
                on ? "bg-[#0f5e57] text-white shadow-[0_10px_24px_-10px_rgba(15,94,87,.7)]" : "bg-white text-slate-700 ring-1 ring-[#e3d5ae] hover:-translate-y-0.5 hover:ring-[#0f5e57]/50"
              }`}
            >
              <span className="block text-[0.95rem] font-semibold leading-tight" style={{ fontFamily: SERIF }}>
                {copy.collection} {cl.n}
              </span>
              <span className={`block text-xs ${on ? "text-[#cfe9e3]" : "text-slate-500"}`}>
                {copy.books} {cl.first}–{cl.last}
              </span>
            </button>
          );
        })}
      </div>

      <div id="idioms-shelf" role="tabpanel" aria-label={`${copy.collection} ${col.n}`} className="relative mt-6">
        {/* key đổi theo Collection để sách mới chạy lại hiệu ứng trồi lên */}
        <ul key={col.n} className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-6 overflow-x-auto px-6 pb-4 pt-10 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
          {col.books.map((b, i) => {
            const open = b.n === 1;
            const book = (
              <Book3D n={b.n} label={open ? undefined : copy.soon}>
                {open ? (
                  <Image src="/brand/idioms/book1-cover.jpg" alt={copy.bookIntro} width={900} height={1103} className="block aspect-[196/241] h-auto w-full object-cover" />
                ) : (
                  <Cloth n={b.n} name={b.name} />
                )}
              </Book3D>
            );
            return (
              <li key={b.n} className="id-rise w-[42vw] max-w-[190px] shrink-0 snap-start lg:w-auto lg:max-w-none" style={{ animationDelay: `${i * 90}ms` } as CSSProperties}>
                {open ? (
                  <Link href={read} prefetch={false} aria-label={`${copy.readBook}: ${copy.bookIntro}`} className="block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0f5e57]">
                    {book}
                  </Link>
                ) : (
                  <div tabIndex={0} className="rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0f5e57]">
                    {book}
                  </div>
                )}
                {/* mặt kệ gỗ sáng, mỗi ô một đoạn nối liền nhau */}
                <div className="id-ledge -mx-3 h-4" aria-hidden />
                <p className="mt-4 px-1 text-center" style={{ fontFamily: SERIF }}>
                  <span className="block text-base font-semibold text-[#0f5e57]">Book {b.n}</span>
                  <span className="block text-sm leading-snug text-slate-600">{b.name}</span>
                </p>
                {open && (
                  <p className="mt-3 text-center">
                    <Link href={read} prefetch={false} className="inline-flex items-center gap-1.5 rounded-full bg-[#dcb461] px-4 py-1.5 text-xs font-bold text-[#2f2108] shadow-md shadow-[#b0853a]/30 transition-colors hover:bg-[#0f5e57] hover:text-white">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden />
                      {copy.readBook}
                    </Link>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/**
 * Một cuốn sách 3D: bìa trước, gáy bên trái, khối giấy bên phải, bìa sau. Đứng nghiêng cho thấy gáy;
 * rê chuột hoặc focus thì quay thẳng ra, nhấc lên, bóng dưới chân giãn ra và một vệt sáng lướt qua bìa.
 */
function Book3D({ n, label, children }: { n: number; label?: string; children: ReactNode }) {
  const t = clothOf(n);
  return (
    <div className="id-book relative [perspective:1100px]">
      <span className="id-floor" aria-hidden />
      <div className="id-body relative [transform-style:preserve-3d]">
        <div className="relative overflow-hidden rounded-r-[4px] rounded-l-[2px]">
          {children}
          {/* nếp gấp gáy bìa và vệt bóng như bìa cứng thật */}
          <span className="pointer-events-none absolute inset-y-0 left-[4%] w-[3px] bg-gradient-to-r from-black/30 via-white/25 to-transparent" aria-hidden />
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-black/15" aria-hidden />
          <span className="id-sheen pointer-events-none absolute inset-0" aria-hidden />
          {label && <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2.5 py-0.5 text-[0.68rem] font-semibold text-[#0f5e57] shadow-sm backdrop-blur">{label}</span>}
        </div>
        {/* gáy */}
        <span
          className="absolute inset-y-0 right-full origin-right rounded-l-[3px]"
          style={{ width: T, transform: "rotateY(-90deg)", background: `linear-gradient(90deg, ${t.dk} 0%, color-mix(in srgb, ${t.dk} 70%, white) 45%, ${t.dk} 100%)` }}
          aria-hidden
        />
        {/* khối giấy */}
        <span
          className="absolute inset-y-[3px] left-full origin-left"
          style={{ width: T - 3, transform: "rotateY(90deg)", background: "repeating-linear-gradient(90deg,#fbf6ea 0 2px,#e6dcc4 2px 3px)" }}
          aria-hidden
        />
        {/* bìa sau */}
        <span className="absolute inset-0 rounded-[3px]" style={{ background: t.dk, transform: `translateZ(-${T}px)` }} aria-hidden />
      </div>
    </div>
  );
}

/** Bìa vải của Book chưa có tranh: đúng kiểu bìa sách lật (vải màu riêng, nền icon mờ, nhãn giấy kem viền vàng). */
function Cloth({ n, name }: { n: number; name: string }) {
  const t = clothOf(n);
  return (
    <div className="relative aspect-[196/241] w-full overflow-hidden" style={{ backgroundColor: t.dk }}>
      <span className="absolute inset-0 text-[#dcb461] opacity-[0.22] [&>svg]:h-full [&>svg]:w-full" aria-hidden dangerouslySetInnerHTML={{ __html: coverWall({ number: n }, `sh${n}`) }} />
      <div
        className="absolute left-[15%] top-[10%] flex h-[66%] w-[70%] flex-col items-center justify-center px-2 text-center"
        style={{ backgroundColor: "#f7f0de", boxShadow: `0 0 0 3px ${t.dk}, 0 0 0 4px #dcb461, 0 0 0 7px ${t.dk}, 0 6px 14px rgba(0,0,0,.4)` }}
      >
        <span className="pointer-events-none absolute inset-[6px] border border-[#b0853a]" aria-hidden />
        <span className="relative text-[0.6rem] uppercase leading-tight tracking-[0.18em]" style={{ fontFamily: SERIF, color: t.ti }}>English Idioms</span>
        <span className="relative my-2 h-px w-8 bg-[#b0853a]" aria-hidden />
        <span className="relative text-4xl font-bold leading-none" style={{ fontFamily: SERIF, color: t.ti }}>{n}</span>
        <span className="relative mt-2 text-[0.66rem] italic leading-tight" style={{ fontFamily: SERIF, color: t.sb }}>{name}</span>
      </div>
    </div>
  );
}

const CSS = `
.id-body{transform:rotateY(30deg);transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.id-book:hover .id-body,.id-book:focus-within .id-body,:focus-visible>.id-book .id-body{transform:rotateY(0) translate3d(0,-14px,24px)}
.id-floor{position:absolute;left:8%;right:4%;bottom:-6px;height:18px;border-radius:50%;background:radial-gradient(closest-side,rgba(60,40,10,.45),transparent);filter:blur(4px);transition:transform .6s cubic-bezier(.2,.8,.2,1),opacity .6s}
.id-book:hover .id-floor,:focus-visible>.id-book .id-floor{transform:scale(.8,.7);opacity:.55}
.id-sheen{background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);transform:translateX(-120%);transition:transform .9s ease}
.id-book:hover .id-sheen,:focus-visible>.id-book .id-sheen{transform:translateX(120%)}
.id-ledge{background:linear-gradient(180deg,#f3e3bf 0%,#d9b47a 35%,#b98a4c 100%);box-shadow:0 1px 0 rgba(255,255,255,.8) inset,0 14px 22px -10px rgba(110,72,20,.55)}
@keyframes idRise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
.id-rise{animation:idRise .7s cubic-bezier(.2,.8,.2,1) both}
@media (prefers-reduced-motion:reduce){.id-rise{animation:none}.id-body,.id-floor,.id-sheen{transition:none}.id-sheen{display:none}}
`;
