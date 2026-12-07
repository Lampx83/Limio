"use client";

import { Check, Mic, Pause, Play, X } from "lucide-react";
import { useRef, useState } from "react";

/**
 * Hai demo bấm được của mục «Trong một Book có gì» trên /english-idioms (thầy chê mục cũ «thiếu demo trực quan», 08/12):
 * nghe một câu thật trong phim rồi tự nói, và một câu quiz đúng dạng trong khoá. Chữ truyền vào từ IDIOMS_COPY.
 */

export function AudioDemo({ src, line, idiom, listen, sayIt }: { src: string; line: string; idiom: string; listen: string; sayIt: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<"idle" | "playing" | "done">("idle");
  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (state === "playing") {
      a.pause();
      setState("idle");
    } else {
      a.currentTime = 0;
      void a.play().then(() => setState("playing")).catch(() => setState("idle"));
    }
  };
  const [before, after] = line.split(idiom);
  return (
    <div className="rounded-2xl bg-[#0f4a45] p-5 text-white">
      <audio ref={ref} src={src} preload="none" onEnded={() => setState("done")} />
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={state === "playing" ? "Pause" : listen}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#dcb461] text-[#2f2108] shadow-lg shadow-black/30 transition-transform hover:scale-105"
        >
          {state === "playing" ? <Pause className="h-6 w-6" aria-hidden /> : <Play className="ml-0.5 h-6 w-6" aria-hidden />}
        </button>
        <div className="flex h-10 flex-1 items-center gap-[3px]" aria-hidden>
          {BARS.map((h, i) => (
            <span
              key={i}
              className="id-eq w-full rounded-full bg-[#f1d584]"
              style={{
                height: `${h}%`,
                opacity: state === "playing" ? 1 : 0.45,
                animation: state === "playing" ? `idEq 0.9s ${(i % 7) * 0.08}s ease-in-out infinite alternate` : undefined,
              }}
            />
          ))}
        </div>
      </div>
      <p className="mt-4 text-[0.95rem] leading-relaxed text-[#e7f1ee]">
        {before}
        <b className="font-semibold text-[#f1d584]">{idiom}</b>
        {after}
      </p>
      <p className={`mt-3 flex items-center gap-2 text-sm font-semibold transition-colors ${state === "done" ? "text-[#f1d584]" : "text-[#9fc4bd]"}`}>
        <Mic className="h-4 w-4" aria-hidden />
        {sayIt}
      </p>
      <style>{"@keyframes idEq{from{transform:scaleY(.35)}to{transform:scaleY(1)}}@media (prefers-reduced-motion:reduce){.id-eq{animation:none!important}}"}</style>
    </div>
  );
}

const BARS = [30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 75, 40, 85, 55, 30, 65, 90, 45, 70, 35, 55, 80, 40, 60];

export function QuizDemo({ q, options, answer, right, wrong }: { q: string; options: string[]; answer: number; right: string; wrong: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const ok = picked === answer;
  return (
    <div>
      <p className="text-[0.95rem] leading-relaxed text-slate-800">{q}</p>
      <div className="mt-3 grid gap-2" role="group">
        {options.map((o, i) => {
          const chosen = picked === i;
          const tone =
            picked === null
              ? "bg-white ring-[#d9c58f] hover:ring-[#0f5e57]"
              : i === answer && ok
                ? "bg-emerald-50 ring-emerald-500 text-emerald-900"
                : chosen
                  ? "bg-rose-50 ring-rose-400 text-rose-900"
                  : "bg-white ring-[#e8dcb8] opacity-70";
          return (
            <button
              key={o}
              type="button"
              onClick={() => setPicked(i)}
              aria-pressed={chosen}
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-[0.95rem] ring-1 transition ${tone}`}
            >
              <span className="italic">{o}</span>
              {chosen && (ok ? <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <X className="h-4 w-4 shrink-0 text-rose-500" aria-hidden />)}
            </button>
          );
        })}
      </div>
      <p className={`mt-3 min-h-[1.5rem] text-sm font-medium ${ok ? "text-emerald-700" : "text-rose-600"}`} aria-live="polite">
        {picked === null ? "" : ok ? right : wrong}
      </p>
    </div>
  );
}
