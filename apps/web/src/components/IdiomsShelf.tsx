"use client";

import Image from "next/image";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { clothOf, coverWall } from "@/lib/idiomsCover";
import { IDIOMS_SERIF, idiomsCoverArt, idiomsCoverPage, type IdiomsCollection } from "@/lib/idiomsLanding";

/**
 * Kệ các Collection trên /english-idioms. Bản đầu (nền lục tối, gáy sách phẳng) thầy chê «tối quá, không có hiệu ứng, nhìn quê»
 * và dặn tham khảo kệ sách Apple Books / Amazon (08/12/2026). Bản này: nền sáng, mỗi Book là một cuốn sách 3D đứng nghiêng
 * thẳng (thầy dặn không để nghiêng), rê chuột thì sách nhấc lên, có vệt sáng lướt qua bìa; chọn Collection bằng hàng nút, đổi Collection
 * thì sách mới lần lượt trồi lên kệ. Trên điện thoại kệ cuộn ngang.
 */

const SERIF = IDIOMS_SERIF;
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
                {cl.extra ? "Extra" : `${copy.collection} ${cl.n}`}
              </span>
              <span className={`block text-xs ${on ? "text-[#cfe9e3]" : "text-slate-500"}`}>
                {cl.first === cl.last ? `Book ${cl.first}` : `${copy.books} ${cl.first}–${cl.last}`}
              </span>
            </button>
          );
        })}
      </div>

      <div id="idioms-shelf" role="tabpanel" aria-label={col.extra ? "Extra" : `${copy.collection} ${col.n}`} className="relative mt-6">
        {/* key đổi theo Collection để sách mới chạy lại hiệu ứng trồi lên */}
        <ul key={col.n} className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-6 overflow-x-auto px-6 pb-4 pt-10 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
          {col.books.map((b, i) => {
            const open = b.n === 1;
            const book = (
              <Book3D n={b.n}>
                {open ? (
                  <Image src="/brand/idioms/book1-cover-v2.jpg" alt={copy.bookIntro} width={900} height={1110} className="block aspect-[196/241] h-auto w-full object-cover" />
                ) : idiomsCoverPage(b.n) ? (
                  <Printed src={idiomsCoverPage(b.n)!} alt={`Book ${b.n}: ${b.name}`} soon={copy.soon} />
                ) : (
                  <Cloth n={b.n} name={b.name} soon={copy.soon} />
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
 * Một cuốn sách 3D: bìa trước, gáy bên trái, khối giấy bên phải, bìa sau. Đứng thẳng (thầy dặn 08/12 không để nghiêng);
 * rê chuột hoặc focus thì nhấc lên, bóng dưới chân giãn ra và một vệt sáng lướt qua bìa.
 */
function Book3D({ n, children }: { n: number; children: ReactNode }) {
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

/** Book đã dựng sách lật nhưng chưa mở đọc: đúng trang bìa của sách (như Book 1), thêm nhãn «Coming soon» ở chỗ trống chân bìa. */
function Printed({ src, alt, soon }: { src: string; alt: string; soon: string }) {
  return (
    <div className="relative aspect-[196/241] w-full [container-type:inline-size]">
      <Image src={src} alt={alt} width={900} height={1110} className="block h-full w-full object-cover" />
      <span className="absolute bottom-[16.5cqw] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#b0853a] px-[3cqw] py-[0.5cqw] font-semibold text-[#2f2108]" style={{ fontSize: "3cqw" }}>
        {soon}
      </span>
    </div>
  );
}

/**
 * Bìa vải của Book chưa in: cùng bố cục bìa sách lật Book 1 (thầy 09/12/2026: «bìa sách làm liền mạch, QR code và box bên trên cho vào
 * 1 box thôi»): một khung giấy kem viền vàng trên nền vải, trong khung có tranh, tên bộ sách, tên Book (bìa không ghi tác giả); ô mã QR ở chân khung
 * tạm là nhãn «Coming soon» cho đến khi Book in xong. Book đã có tranh bìa riêng (idiomsCoverArt) thì hiện tranh, chưa có thì hiện
 * số Book trong vòng hoa văn. Tranh chiếm cùng chỗ, cùng cỡ và mờ dần thành hình oval như bìa Book 1 (thầy 16/12: «cần có sự đồng nhất»). Cỡ chữ theo bề rộng bìa (đơn vị cqw) để bìa nhỏ trên điện thoại vẫn đúng tỉ lệ.
 */
function Cloth({ n, name, soon }: { n: number; name: string; soon: string }) {
  const t = clothOf(n);
  const art = idiomsCoverArt(n);
  return (
    <div className="relative aspect-[196/241] w-full overflow-hidden [container-type:inline-size]" style={{ backgroundColor: t.dk }}>
      <span className="absolute inset-0 text-[#dcb461] opacity-[0.2] [&>svg]:h-full [&>svg]:w-full" aria-hidden dangerouslySetInnerHTML={{ __html: coverWall({ number: n }, `sh${n}`) }} />
      <div
        className="absolute left-[13.4%] top-[6.8%] flex h-[83.1%] w-[73.2%] flex-col items-center text-center"
        style={{ backgroundColor: "#f6efdc", boxShadow: `0 0 0 0.6cqw ${t.dk}, 0 0 0 0.9cqw #c9a45a, 0 2cqw 5cqw rgba(0,0,0,.35)` }}
      >
        <span className="pointer-events-none absolute inset-[2.2cqw] border border-[#c9a45a]/80" aria-hidden />
        <div className="relative mt-[3.9cqw] flex h-[67.4%] w-[80%] shrink-0 items-center justify-center overflow-hidden">
          {art ? (
            <Image src={art} alt="" fill sizes="(min-width: 1024px) 15vw, 30vw" className="object-cover" />
          ) : (
            <span className="flex aspect-square h-[78%] items-center justify-center rounded-full" style={{ background: `radial-gradient(circle, #fbf6ea 0%, #efe3c4 70%, transparent 71%)`, boxShadow: "inset 0 0 0 0.5cqw #c9a45a55" }}>
              <span className="font-semibold italic leading-none" style={{ fontFamily: SERIF, color: t.ti, fontSize: "17cqw" }}>{n}</span>
            </span>
          )}
        </div>
        <span className="relative mt-[2.6cqw] leading-none" style={{ fontFamily: SERIF, color: t.ti, fontSize: "7.4cqw" }}>English Idioms</span>
        <span className="relative my-[1.2cqw] flex items-center gap-[1cqw]" aria-hidden>
          <i className="block h-px w-[9cqw] bg-[#b0853a]" />
          <i className="block h-[1.4cqw] w-[1.4cqw] rotate-45 bg-[#b0853a]" />
          <i className="block h-px w-[9cqw] bg-[#b0853a]" />
        </span>
        <span className="relative px-[4cqw] italic leading-tight" style={{ fontFamily: SERIF, color: t.sb, fontSize: "4cqw" }}>Book {n}: {name}</span>
        <span className="relative mt-auto mb-[3cqw] w-[80%] border-t border-[#c9a45a]/70 pt-[1.8cqw]">
          <span className="inline-block rounded-full border border-[#b0853a] px-[3cqw] py-[0.5cqw] font-semibold" style={{ color: t.ti, fontSize: "3cqw" }}>{soon}</span>
        </span>
      </div>
    </div>
  );
}

const CSS = `
.id-body{transform:none;transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.id-book:hover .id-body,.id-book:focus-within .id-body,:focus-visible>.id-book .id-body{transform:translate3d(0,-14px,0)}
.id-floor{position:absolute;left:8%;right:4%;bottom:-6px;height:18px;border-radius:50%;background:radial-gradient(closest-side,rgba(60,40,10,.45),transparent);filter:blur(4px);transition:transform .6s cubic-bezier(.2,.8,.2,1),opacity .6s}
.id-book:hover .id-floor,:focus-visible>.id-book .id-floor{transform:scale(.8,.7);opacity:.55}
.id-sheen{background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);transform:translateX(-120%);transition:transform .9s ease}
.id-book:hover .id-sheen,:focus-visible>.id-book .id-sheen{transform:translateX(120%)}
.id-ledge{background:linear-gradient(180deg,#f3e3bf 0%,#d9b47a 35%,#b98a4c 100%);box-shadow:0 1px 0 rgba(255,255,255,.8) inset,0 14px 22px -10px rgba(110,72,20,.55)}
@keyframes idRise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
.id-rise{animation:idRise .7s cubic-bezier(.2,.8,.2,1) both}
@media (prefers-reduced-motion:reduce){.id-rise{animation:none}.id-body,.id-floor,.id-sheen{transition:none}.id-sheen{display:none}}
`;
