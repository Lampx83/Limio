"use client";

import Image from "next/image";
import { Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Chuyển động của trang /english-idioms (thầy 09/12/2026: «thêm hiệu ứng animation nhẹ nhàng, hiện đại… có vài animation tự chuyển,
 * còn vài cái thì di chuột vào mới hoạt động»). Phần tự chạy ở đây: hiện dần khi cuộn tới, số đếm lên, demo AR tự diễn.
 * Phần chạy khi rê chuột nằm ở class CSS trong IdiomsLanding. Người dùng bật «giảm chuyển động» thì mọi thứ hiện sẵn, đứng yên.
 */

/** Gọi `on` một lần khi phần tử lọt vào màn hình (hoặc ngay nếu trình duyệt không có IntersectionObserver). */
function useSeen<T extends Element>(margin = "0px 0px -12% 0px") {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") return setSeen(true);
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen, margin]);
  return [ref, seen] as const;
}

/**
 * Bọc một khối: khi cuộn tới thì các con trực tiếp có class `id-r` lần lượt trồi lên (cách nhau `step` ms).
 * Chưa chạy JS (SSR) thì khối vẫn hiện đủ, vì class ẩn chỉ gắn sau khi hydrate.
 */
export function Reveal({ children, className = "", step = 90, as: Tag = "div" }: { children: ReactNode; className?: string; step?: number; as?: "div" | "section" | "ul" | "ol" }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [armed, setArmed] = useState(false);
  useEffect(() => setArmed(true), []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>(":scope > .id-r, :scope > * > .id-r").forEach((c, i) => c.style.setProperty("--id-d", `${i * step}ms`));
  }, [ref, step]);
  return (
    <Tag ref={ref as never} className={`${armed ? "id-armed" : ""} ${seen ? "id-in" : ""} ${className}`}>
      {children}
    </Tag>
  );
}

/** Số đếm từ 0 lên `to` khi cuộn tới. Chữ không phải số (vd «Free») thì giữ nguyên. */
export function CountUp({ value, run = 0 }: { value: string; run?: number }) {
  const m = /^(\D*)(\d+)(.*)$/.exec(value);
  const [ref, seen] = useSeen<HTMLSpanElement>("0px");
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!m || !seen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = Number(m[2]);
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1400);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, value, run]);
  return <span ref={ref} className="tabular-nums">{m && n !== null ? `${m[1]}${n}${m[3]}` : value}</span>;
}

/**
 * Một ô của dải số liệu (thầy 09/12: «di chuột vào cần có hiệu ứng»): rê chuột vào thì nền ấm lên, con số nhích lên
 * và đếm lại từ đầu, gạch vàng mảnh mở ra dưới số. Máy đặt giảm chuyển động thì chỉ đổi màu nền và gạch.
 */
export function StatCell({ value, label, fontFamily }: { value: string; label: string; fontFamily: string }) {
  const [run, setRun] = useState(0);
  return (
    <div onMouseEnter={() => setRun((r) => r + 1)} className="group px-3 py-5 text-center transition-colors duration-300 first:rounded-l-2xl last:rounded-r-2xl hover:bg-[#fbf6ea] sm:px-6">
      <dt className="sr-only">{label}</dt>
      <dd>
        <span className="block text-3xl font-bold text-[#0f5e57] transition-transform duration-300 ease-out motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:scale-110 sm:text-4xl" style={{ fontFamily }}>
          <CountUp value={value} run={run} />
        </span>
        <span aria-hidden="true" className="mx-auto mt-1.5 block h-0.5 w-8 origin-center scale-x-0 rounded-full bg-[#c9a14a] transition-transform duration-300 ease-out group-hover:scale-x-100" />
        <span className="mt-1 block text-xs font-medium text-slate-600 transition-colors duration-300 group-hover:text-[#0f5e57] sm:text-sm">{label}</span>
      </dd>
    </div>
  );
}

/**
 * Chân dung động của mục «Meet Rosie's family» (thầy 08/12: «sống động hơn, cử động nhẹ nhàng, không phát ra âm thanh, lặp đi lặp lại
 * quay ngang quay ngửa khi di chuột vào»). Ảnh đứng là khung đầu của clip nên lúc bắt đầu chạy không bị giật. Rê chuột vào (hoặc
 * chạm trên điện thoại) thì clip tắt tiếng phát lặp; clip đi tới rồi đi lùi nên vòng lặp liền. Máy đặt giảm chuyển động thì đứng yên.
 */
/*
 * Thầy 08/12: «thỉnh thoảng những người ở đây có chuyển động nhé, kể cả không di chuột vào» và «mỗi người 2-3 chuyển động».
 * Một bộ hẹn giờ chung cho cả lưới: cứ vài giây chọn ngẫu nhiên một người đang hiện trên màn hình, đang đứng yên, cho diễn một
 * động tác rồi về dáng đứng. Tối đa hai người cùng cử động để trang không rối mắt; tab ẩn thì nghỉ.
 */
type Idle = { visible: boolean; busy: () => boolean; act: () => void };
const idlers = new Set<Idle>();
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let lastIdle: Idle | undefined;
function idleTick() {
  idleTimer = setTimeout(idleTick, 2600 + Math.random() * 2800);
  if (document.hidden) return;
  const all = [...idlers];
  if (all.filter((p) => p.busy()).length >= 2) return;
  const free = all.filter((p) => p.visible && !p.busy() && p !== lastIdle);
  const pick = free[Math.floor(Math.random() * free.length)];
  if (!pick) return;
  lastIdle = pick;
  pick.act();
}
function joinIdle(p: Idle) {
  idlers.add(p);
  if (!idleTimer) idleTimer = setTimeout(idleTick, 1500);
  return () => {
    idlers.delete(p);
    if (!idlers.size && idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = undefined;
    }
  };
}

/**
 * Clip động tác thứ n của một người. Mỗi clip đi tới rồi đi lùi, và mọi clip của một người bắt đầu đúng khung của ảnh đứng
 * (family-<id>-live.jpg) nên nối clip này sang clip kia không bị nhảy. Thay tệp thì tăng số `v` để trình duyệt không dùng bản cũ.
 */
export const familyClip = (img: string, n: number) => `/brand/idioms/family-${img}${n ? `-${n + 1}` : ""}.mp4?v=3`;

export function LivePortrait({ img, alt, clips = 1 }: { img: string; alt: string; clips?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  // "hover": đang rê chuột, diễn hết động tác này sang động tác khác; "idle": tự diễn một động tác; "leaving": đang về dáng đứng
  const mode = useRef<"hover" | "idle" | "leaving" | null>(null);
  const clip = useRef(0);
  const srcOf = (n: number) => familyClip(img, n);
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // mỗi lần diễn chọn động tác khác lần trước (có một clip thì lặp lại clip đó)
  const start = (next: boolean) => {
    const v = ref.current;
    if (!v) return;
    if (next && clips > 1) {
      clip.current = (clip.current + 1 + Math.floor(Math.random() * (clips - 1))) % clips;
      v.src = srcOf(clip.current);
    }
    setOn(true);
    void v.play().catch(() => {
      mode.current = null;
      setOn(false);
    });
  };
  const play = () => {
    if (reduced()) return;
    const was = mode.current;
    mode.current = "hover";
    if (was === null) start(true);
  };
  // Thầy 08/12: bỏ chuột ra thì nhân vật cử động tiếp cho tới khi về dáng ban đầu, không nhảy về khung đầu. Clip đi tới rồi đi lùi
  // (khung ở giây t giống khung ở giây dài−t), nên đang ở nửa đầu thì chuyển sang khung giống hệt ở nửa sau và chạy nốt: đường về ngắn nhất.
  const stop = () => {
    const v = ref.current;
    if (!v || v.paused) {
      mode.current = null;
      return setOn(false);
    }
    mode.current = "leaving";
    if (Number.isFinite(v.duration) && v.currentTime < v.duration / 2) v.currentTime = v.duration - v.currentTime;
  };
  // hết một động tác thì đang ở dáng đứng: còn rê chuột thì diễn động tác kế, không thì tắt
  const ended = () => {
    if (mode.current === "hover") return start(true);
    mode.current = null;
    setOn(false);
  };

  useEffect(() => {
    const el = box.current;
    if (!el || reduced()) return;
    const me: Idle = {
      visible: false,
      busy: () => mode.current !== null,
      act: () => {
        mode.current = "idle";
        start(true);
      },
    };
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => (me.visible = !!e?.isIntersecting), { threshold: 0.6 });
    if (io) io.observe(el);
    else me.visible = true;
    const leave = joinIdle(me);
    return () => {
      io?.disconnect();
      leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, clips]);

  return (
    <div ref={box} className="relative" onMouseEnter={play} onMouseLeave={stop} onTouchStart={() => (mode.current === "hover" ? stop() : play())}>
      <Image src={`/brand/idioms/family-${img}-live.jpg`} alt={alt} width={480} height={600} className="aspect-[4/5] h-auto w-full object-cover" />
      <video
        ref={ref}
        src={srcOf(0)}
        muted
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        onEnded={ended}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${on ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

/**
 * Demo AR tự diễn (thầy 09/12: «cho demo AR luôn ở đây thì hay»): điện thoại trượt tới trang sách, khung quét tìm tranh có dấu AR,
 * bắt được thì phim thật của thành ngữ chạy đè đúng chỗ tranh, rồi điện thoại lùi ra và vòng lại. Chỉ chạy khi cuộn tới;
 * phim tắt tiếng, phát lặp. Rê chuột vào thì dừng vòng ở lúc phim đang chạy để xem cho kỹ.
 */
export function ArLiveDemo({ pageAlt, liveLabel }: { pageAlt: string; liveLabel: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>("0px");
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v || !seen) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    v.muted = true;
    void v.play().catch(() => undefined);
  }, [seen]);
  return (
    <div ref={ref} className={`id-ar relative mx-auto w-full max-w-lg pb-6 ${seen ? "id-ar-run" : ""}`}>
      {/* Sách in mở trên bàn (thầy 09/12/2026: «phải thể hiện đó là sách in»): bìa cứng vải lục lộ viền, hai trang giấy có gáy hằn bóng,
          mép giấy xếp lớp ở đáy; trang phải là trang tranh mực mang dấu AR, trang trái là trang đầu của cùng thành ngữ. */}
      <div className="relative w-[86%] [transform:perspective(1400px)_rotateX(14deg)_rotate(-3deg)] [transform-origin:50%_100%]">
        <div className="absolute -inset-x-[2.2%] -top-[2%] -bottom-[4.5%] rounded-[6px] bg-[#0f4d46] shadow-[0_34px_50px_-18px_rgba(0,0,0,.75)] ring-1 ring-black/30" aria-hidden />
        {/* mép giấy xếp lớp: vài vạch mảnh dưới đáy hai trang */}
        <div className="absolute inset-x-[0.6%] -bottom-[2.6%] h-[3%] rounded-b-[3px] bg-[repeating-linear-gradient(180deg,#f4ead2_0_1px,#d9c9a3_1px_2px)]" aria-hidden />
        <div className="relative grid grid-cols-2 overflow-hidden rounded-[3px] bg-[#fbf5e6]">
          <Image src="/brand/idioms/page-easier.jpg" alt="" width={720} height={888} className="h-auto w-full" />
          <div className="relative">
            <Image src="/brand/idioms/page-easier-ar.jpg" alt={pageAlt} width={720} height={888} className="h-auto w-full" />
            <span className="id-ar-seal absolute left-[19%] top-[5%] h-[29%] w-[62%] rounded-md border-2 border-[#f1d584]" aria-hidden />
          </div>
          {/* gáy sách: bóng hằn giữa hai trang, giấy cong sáng dần ra mép ngoài */}
          <span className="pointer-events-none absolute inset-y-0 left-1/2 w-[16%] -translate-x-1/2 bg-[linear-gradient(90deg,transparent,rgba(70,45,10,.08)_35%,rgba(50,30,5,.38)_50%,rgba(70,45,10,.08)_65%,transparent)]" aria-hidden />
          <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,.10),transparent_12%,transparent_88%,rgba(0,0,0,.10))]" aria-hidden />
        </div>
      </div>
      <div className="id-ar-phone absolute -right-[2%] top-[36%] w-[34%] rounded-[1.9rem] bg-[#111] p-2 shadow-[0_30px_50px_-12px_rgba(0,0,0,.7)] ring-1 ring-white/15">
        <div className="relative overflow-hidden rounded-[1.45rem] bg-black">
          <div className="relative aspect-[540/959] overflow-hidden">
            <Image src="/brand/idioms/ar-camera-easier.jpg" alt="" fill sizes="220px" className="object-cover brightness-90" />
            <div className="id-ar-film absolute left-[9.1%] top-[7.3%] w-[84%] overflow-hidden rounded-[2px] shadow-lg ring-1 ring-white/60">
              <video
                ref={video}
                className="block aspect-video h-auto w-full object-cover"
                src="/brand/idioms/film-easier.mp4"
                poster="/brand/idioms/film-easier-2.webp"
                muted
                loop
                playsInline
                preload="none"
                aria-hidden
                tabIndex={-1}
              />
            </div>
            <span className="id-ar-lock absolute left-[6.5%] top-[5.6%] h-[30%] w-[89%] rounded-md border-2 border-[#f1d584]" aria-hidden />
          </div>
          <span className="absolute left-1/2 top-3 h-1.5 w-12 -translate-x-1/2 rounded-full bg-white/25" aria-hidden />
          <span className="id-ar-badge absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[0.65rem] font-semibold text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff5a4e]" aria-hidden />
            <Play className="h-3 w-3 fill-current" aria-hidden /> {liveLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

/** CSS của mọi chuyển động trên trang (gắn một lần ở IdiomsLanding). Dùng dangerouslySetInnerHTML: chữ «>» làm lệch hydrate. */
export const MOTION_CSS = `
/* hiện dần: animation chỉ giữ trạng thái đầu (backwards), chạy xong thì trả transform lại cho hiệu ứng rê chuột */
@keyframes idIn{from{opacity:0;transform:translate3d(0,22px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
.id-armed:not(.id-in) .id-r{opacity:0}
.id-armed.id-in .id-r{animation:idIn .8s cubic-bezier(.2,.8,.2,1) var(--id-d,0ms) backwards}
@keyframes idFloat{0%,100%{transform:translate3d(0,0,0) rotate(var(--id-rot,0deg))}50%{transform:translate3d(0,-10px,0) rotate(var(--id-rot,0deg))}}
.id-float{animation:idFloat 7s ease-in-out infinite}
.id-float-slow{animation:idFloat 9s ease-in-out infinite;animation-delay:-3s}
@keyframes idGlow{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:.9;transform:scale(1.06)}}
.id-glow{animation:idGlow 6s ease-in-out infinite}
@keyframes idSheen{0%,70%{transform:translateX(-130%)}100%{transform:translateX(130%)}}
.id-cta{position:relative;overflow:hidden}
.id-cta:after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.55) 50%,transparent 65%);transform:translateX(-130%);animation:idSheen 5s ease-in-out 1.2s infinite}
.id-lift{transition:transform .5s cubic-bezier(.2,.8,.2,1),box-shadow .5s}
.id-lift:hover{transform:translate3d(0,-6px,0);box-shadow:0 26px 44px -24px rgba(80,50,10,.55)}
.id-zoom img,.id-zoom video{transition:transform .9s cubic-bezier(.2,.8,.2,1),opacity .3s}
.id-zoom:hover img,.id-zoom:hover video{transform:scale(1.06)}
.id-tilt{transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.id-tilt:hover{transform:rotate(0deg) translate3d(0,-6px,0) scale(1.04)}

/* Rosie công nghệ (IdiomsRosieTech): quỹ đạo quay chậm, bệ sáng thở, sóng âm nhảy */
@keyframes idOrbit{to{transform:rotate(360deg)}}
.id-orbit{animation:idOrbit 48s linear infinite}
.id-orbit-rev{animation-duration:64s;animation-direction:reverse}
@keyframes idHolo{0%,100%{opacity:.35}50%{opacity:.9}}
.id-holo{animation:idHolo 3.6s ease-in-out infinite}
@keyframes idWave{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
.id-wave{transform-box:fill-box;transform-origin:bottom;animation:idWave 1.1s ease-in-out infinite}
@keyframes idScreen{0%{opacity:0}3%,25%{opacity:1}28%,100%{opacity:0}}
.id-screen{animation:idScreen 12s linear infinite both}
@keyframes idProgress{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.id-progress{transform-box:fill-box;transform-origin:left;animation:idProgress 3s linear infinite}
@media (max-width:639px){.id-chips .id-float{animation:none}}

/* Demo AR: vòng 9 giây. 0–18% điện thoại trượt tới, 18–34% khung quét dò tranh, 34–86% phim chạy, 86–100% lùi ra. */
.id-ar-phone{transform:rotate(5deg)}
.id-ar-film,.id-ar-lock,.id-ar-badge{opacity:1}
.id-ar-seal{opacity:0}
@keyframes idArPhone{0%{transform:translate3d(28%,10%,0) rotate(12deg);opacity:0}12%{opacity:1}18%,86%{transform:rotate(5deg);opacity:1}100%{transform:translate3d(28%,10%,0) rotate(12deg);opacity:0}}
@keyframes idArSeal{0%,14%{opacity:0;transform:scale(1.08)}20%,30%{opacity:1;transform:scale(1)}36%,100%{opacity:0;transform:scale(1)}}
@keyframes idArLock{0%,18%{opacity:0;transform:scale(1.12)}24%{opacity:1;transform:scale(1)}28%{opacity:.4}32%{opacity:1}36%,100%{opacity:0}}
@keyframes idArFilm{0%,33%{opacity:0;transform:scale(.92)}38%,84%{opacity:1;transform:scale(1)}90%,100%{opacity:0;transform:scale(1)}}
@keyframes idArBadge{0%,36%{opacity:0;transform:translate3d(-50%,6px,0)}40%,84%{opacity:1;transform:translate3d(-50%,0,0)}90%,100%{opacity:0;transform:translate3d(-50%,0,0)}}
.id-ar-run .id-ar-phone{animation:idArPhone 9s cubic-bezier(.45,.05,.2,1) infinite}
.id-ar-run .id-ar-seal{animation:idArSeal 9s ease-in-out infinite}
.id-ar-run .id-ar-lock{animation:idArLock 9s ease-in-out infinite}
.id-ar-run .id-ar-film{animation:idArFilm 9s ease-in-out infinite}
.id-ar-run .id-ar-badge{animation:idArBadge 9s ease-in-out infinite}
.id-ar-run:hover *{animation-play-state:paused}

@media (prefers-reduced-motion:reduce){
  .id-armed:not(.id-in) .id-r{opacity:1}.id-armed.id-in .id-r{animation:none}
  .id-float,.id-float-slow,.id-glow,.id-cta:after,.id-orbit,.id-holo,.id-wave,.id-screen,.id-progress{animation:none}
  .id-ar-run *{animation:none!important}
  .id-lift,.id-zoom img,.id-zoom video,.id-tilt{transition:none}
}
`;
