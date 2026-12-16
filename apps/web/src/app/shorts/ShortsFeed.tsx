"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Channel, Short } from "@/lib/shorts";

const media = (name: string) => `/shorts/media/${name}`;
const button = "flex min-h-11 items-center justify-center rounded-full border border-white/30 bg-white/10 px-4 text-meta font-semibold backdrop-blur";

/**
 * Lướt dọc, mỗi video một màn hình. Trình duyệt chỉ cho tự phát khi tắt tiếng, nên mở trang là video chạy không tiếng;
 * chạm một lần là có tiếng và giữ tiếng cho các video sau. Nút nằm dưới video, không che chữ trong hình.
 */
export function ShortsFeed({ items, start, channels, channel }: { items: Short[]; start: number; channels: Channel[]; channel?: string }) {
  const feed = useRef<HTMLDivElement>(null);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const [active, setActive] = useState(start);
  const [sound, setSound] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    el.scrollTop = start * el.clientHeight;
    // video nào chiếm phần lớn màn hình thì là video đang xem
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
      },
      { root: el, threshold: 0.6 },
    );
    el.querySelectorAll("[data-index]").forEach((s) => watch.observe(s));
    return () => watch.disconnect();
  }, [start]);

  useEffect(() => {
    setPaused(false);
    setProgress(0);
    setCopied(false);
    videos.current.forEach((v, i) => {
      if (!v || i === active) return;
      v.pause();
      v.currentTime = 0;
    });
    const url = new URL(window.location.href);
    url.searchParams.set("v", items[active]!.id);
    window.history.replaceState(window.history.state, "", url);
  }, [active, items]);

  useEffect(() => {
    const v = videos.current[active];
    if (!v) return;
    v.muted = !sound;
    if (paused) {
      v.pause();
      return;
    }
    v.play().catch((e: DOMException) => {
      if (e.name !== "NotAllowedError") return; // lướt nhanh thì lệnh phát bị huỷ, không phải lỗi
      // trình duyệt không cho tự phát có tiếng: phát không tiếng, người xem chạm để bật lại
      v.muted = true;
      setSound(false);
      v.play().catch(() => setPaused(true));
    });
  }, [active, sound, paused]);

  /** Phải chạy ngay trong cú chạm: iPhone chỉ cho bật tiếng những video đã được người xem chạm vào. */
  const toggleSound = useCallback(() => {
    const on = !sound;
    videos.current.forEach((v, i) => {
      if (!v) return;
      v.muted = !on;
      if (on && Math.abs(i - active) <= 2) {
        v.play().catch(() => {});
        if (i !== active) v.pause();
      }
    });
    setSound(on);
    if (on) setPaused(false);
  }, [sound, active]);

  const go = useCallback((index: number) => {
    const el = feed.current;
    el?.scrollTo({ top: index * el.clientHeight, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("button, a, input, textarea")) return;
      if (e.key === "ArrowDown") go(Math.min(items.length - 1, active + 1));
      else if (e.key === "ArrowUp") go(Math.max(0, active - 1));
      else if (e.key === " ") setPaused((p) => !p);
      else if (e.key === "m") toggleSound();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, items.length, go, toggleSound]);

  async function share(s: Short) {
    const url = `${window.location.origin}${window.location.pathname}?v=${s.id}`;
    if (navigator.share) {
      await navigator.share({ title: s.title, url }).catch(() => {}); // người xem đóng bảng chia sẻ
      return;
    }
    await navigator.clipboard.writeText(url).then(
      () => setCopied(true),
      () => window.prompt("Copy this link", url),
    );
  }

  return (
    <main className="fixed inset-0 z-[100] bg-black text-white" lang="en">
      <h1 className="sr-only">Shorts</h1>
      <Link href="/" className="absolute left-3 top-3 z-10 rounded-full bg-black/50 px-3 py-1.5 text-meta font-semibold backdrop-blur">
        ‹ Limio
      </Link>
      {channels.length > 0 && (
        <nav aria-label="Channels" className="absolute left-24 right-20 top-3 z-10 flex gap-1.5 overflow-x-auto [justify-content:safe_center] [scrollbar-width:none]">
          {[{ slug: "", name: "All" }, ...channels].map((c) => {
            const current = c.slug === (channel ?? "");
            return (
              <Link
                key={c.slug}
                href={c.slug ? `/shorts/${c.slug}` : "/shorts"}
                aria-current={current ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-meta font-semibold backdrop-blur ${current ? "bg-[#F2C75C] text-[#14332F]" : "bg-black/50"}`}
              >
                {c.name}
              </Link>
            );
          })}
        </nav>
      )}
      <p className="absolute right-3 top-3 z-10 rounded-full bg-black/50 px-3 py-1.5 text-meta tabular-nums backdrop-blur">
        {active + 1} / {items.length}
      </p>

      <div ref={feed} className="h-[100dvh] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {items.map((s, i) => (
          <section key={s.id} data-index={i} className="flex h-[100dvh] snap-start snap-always flex-col items-center">
            <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
              <video
                ref={(v) => {
                  videos.current[i] = v;
                }}
                src={media(s.video)}
                poster={media(s.poster)}
                preload={Math.abs(i - active) <= 1 ? "auto" : "none"}
                playsInline
                loop
                muted
                aria-label={s.meaning ? `${s.title}: ${s.meaning}` : s.title}
                className="h-full w-full object-contain"
                onClick={() => (sound ? setPaused((p) => !p) : toggleSound())}
                onTimeUpdate={(e) => {
                  if (i === active) setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1));
                }}
              />
              {i === active && !sound && !paused && (
                <p className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-black/70 px-5 py-3 text-body font-semibold">
                  Tap for sound
                </p>
              )}
              {i === active && paused && (
                <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 pl-1 text-3xl">
                  ▶
                </span>
              )}
            </div>

            <div className="h-1 w-full max-w-md bg-white/15">
              <div className="h-full bg-[#F2C75C]" style={{ width: `${i === active ? progress * 100 : 0}%` }} />
            </div>
            <div className="flex w-full max-w-md items-center justify-between gap-2 px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2.5">
              <button type="button" className={button} onClick={toggleSound} aria-pressed={sound}>
                {sound ? "Sound on" : "Sound off"}
              </button>
              {s.card && (
                <Link href={`/cards/english-idioms/${s.card}`} className={`${button} flex-1 !border-[#F2C75C] !bg-[#F2C75C] text-[#14332F]`}>
                  Learn this idiom
                </Link>
              )}
              <button type="button" className={button} onClick={() => share(s)}>
                {copied && i === active ? "Link copied" : "Share"}
              </button>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
