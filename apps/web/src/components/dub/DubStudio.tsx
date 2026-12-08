"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Clapperboard, Mic, Play, RotateCcw, Square } from "lucide-react";
import { isNarratorLine, parseVtt, type DubCue, type DubFilm } from "@/lib/dubFilms";

/**
 * Phòng lồng tiếng một phim nhà Rosie. Phim chạy; tới câu của nhân vật thì tiếng gốc tắt, câu thoại hiện to, học viên đọc
 * thay. Hết phim thì xem lại bản của mình: phim vẫn chạy, nhưng ở đúng các câu đó là giọng học viên.
 *
 * - Ghi MỘT bản liền suốt phim, rồi chỉ phát lại các đoạn nằm trong cửa sổ câu thoại. Ngoài cửa sổ, micro thu cả tiếng phim
 *   từ loa, nhưng đoạn đó không bao giờ được phát. Trong cửa sổ, tiếng phim đã tắt nên micro chỉ có giọng người học.
 * - Phát lại bằng Web Audio (giải mã bản ghi rồi hẹn giờ từng đoạn). Bản webm do MediaRecorder sinh không tua được ổn định.
 * - Phim tải trọn vào bộ nhớ trước (khoảng 8 MB) để không khựng giữa chừng. Khựng sẽ làm lệch giọng so với hình.
 * - Bấm «Action!» thì ghi âm và phát phim trong cùng cú bấm, vì Safari iOS chỉ cho phát có tiếng khi người dùng vừa bấm.
 * - Bản ghi ở lại trong trình duyệt. Máy chủ chỉ nhận số đo của lượt (sự kiện dub.take.completed).
 */

/** Cửa sổ đọc: mở sớm một chút, đóng muộn hơn để người học kịp nói hết câu. */
const LEAD = 0.15;
const TAIL = 0.6;
/** Báo trước câu sắp tới (giây). */
const PREVIEW = 1.8;

type Phase = "loading" | "intro" | "armed" | "recording" | "decoding" | "done" | "replay" | "original";
type Win = { start: number; end: number; text: string };

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"]) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return undefined;
}

const ERRORS = {
  load: "The film didn't load. Check your connection and refresh the page.",
  mic: "The microphone is blocked. Allow it in your browser's site settings, then tap Turn on the mic again.",
  unsupported: "This browser can't record sound. Open the page in Chrome or Safari.",
  decode: "Your recording couldn't be played back. Tap Try again.",
} as const;

export default function DubStudio({ film }: { film: DubFilm }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [cues, setCues] = useState<DubCue[]>([]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);
  const [active, setActive] = useState(-1);
  const [next, setNext] = useState(-1);
  const [doneCount, setDoneCount] = useState(0);
  const [level, setLevel] = useState(0);
  const [take, setTake] = useState(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const rafRef = useRef(0);
  const phaseRef = useRef<Phase>("loading");
  const activeRef = useRef(-1);
  const nextRef = useRef(-1);
  /** Vị trí trong bản ghi = vị trí phim + offset (giây). */
  const offsetRef = useRef(0);
  const recStartRef = useRef(0);
  const levelRef = useRef(0);

  const wins: Win[] = useMemo(
    () =>
      cues
        .filter((c) => !isNarratorLine(c.text, film.idiom))
        .map((c) => ({ start: Math.max(0, c.start - LEAD), end: c.end + TAIL, text: c.text })),
    [cues, film.idiom],
  );
  const speakingSec = useMemo(() => wins.reduce((s, w) => s + (w.end - w.start), 0), [wins]);

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  // Tải phim trọn vào bộ nhớ và đọc phụ đề.
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    Promise.all([
      fetch(film.video).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("video")))),
      fetch(film.vtt).then((r) => (r.ok ? r.text() : Promise.reject(new Error("vtt")))),
    ])
      .then(([blob, vtt]) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setVideoUrl(url);
        setCues(parseVtt(vtt));
        go("intro");
      })
      .catch(() => !cancelled && setError("load"));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [film.video, film.vtt]);

  const stopSources = () => {
    for (const s of sourcesRef.current) {
      try {
        s.stop();
      } catch {
        /* đã dừng */
      }
    }
    sourcesRef.current = [];
  };

  // Dọn micro, vòng lặp, Web Audio khi rời trang.
  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
      stopSources();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      void ctxRef.current?.close();
    },
    [],
  );

  /** Mỗi khung hình: tắt tiếng phim trong cửa sổ câu thoại, cập nhật câu đang đọc và câu sắp tới. */
  const tick = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    const p = phaseRef.current;
    const gated = p === "recording" || p === "replay";
    const i = gated ? wins.findIndex((w) => t >= w.start && t < w.end) : -1;
    v.muted = i >= 0;
    if (i !== activeRef.current) {
      if (activeRef.current >= 0 && p === "recording") setDoneCount((n) => Math.max(n, activeRef.current + 1));
      activeRef.current = i;
      setActive(i);
    }
    const n = gated && i < 0 ? wins.findIndex((w) => t < w.start && w.start - t < PREVIEW) : -1;
    if (n !== nextRef.current) {
      nextRef.current = n;
      setNext(n);
    }
    if (p === "recording" && analyserRef.current) {
      const a = analyserRef.current;
      const buf = new Uint8Array(a.fftSize);
      a.getByteTimeDomainData(buf);
      let peak = 0;
      for (const x of buf) peak = Math.max(peak, Math.abs(x - 128));
      const lv = i >= 0 ? Math.round(Math.min(1, peak / 64) * 20) / 20 : 0;
      if (lv !== levelRef.current) {
        levelRef.current = lv;
        setLevel(lv);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [wins]);

  const startLoop = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  };

  const resetVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
    v.muted = false;
    activeRef.current = -1;
    nextRef.current = -1;
    setActive(-1);
    setNext(-1);
  };

  const watchOriginal = () => {
    const v = videoRef.current;
    if (!v) return;
    stopSources();
    resetVideo();
    go("original");
    void v.play();
  };

  const turnOnMic = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("unsupported");
      return;
    }
    // Tạo AudioContext ngay trong cú bấm: Safari chỉ cho chạy khi người dùng vừa bấm.
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = ctxRef.current ?? new Ctx();
    ctxRef.current = ctx;
    void ctx.resume();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      analyserRef.current = analyser;
      resetVideo();
      go("armed");
    } catch {
      setError("mic");
    }
  };

  /** Ghi âm và phát phim trong cùng một cú bấm. */
  const action = () => {
    const v = videoRef.current;
    const stream = streamRef.current;
    if (!v || !stream) return;
    stopSources();
    resetVideo();
    setDoneCount(0);
    chunksRef.current = [];
    recStartRef.current = 0;
    const mime = pickMime();
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    recRef.current = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size) chunksRef.current.push(e.data);
    };
    rec.onstart = () => {
      recStartRef.current = performance.now();
    };
    const onPlaying = () => {
      // Lúc phim thật sự chạy: bản ghi đã chạy được (now - recStart) giây, phim đang ở v.currentTime.
      const recPos = (performance.now() - (recStartRef.current || performance.now())) / 1000;
      offsetRef.current = recPos - v.currentTime;
    };
    v.addEventListener("playing", onPlaying, { once: true });
    rec.onstop = () => void finish(rec.mimeType || mime || "audio/webm");
    rec.start(250);
    go("recording");
    startLoop();
    void v.play();
  };

  const finish = async (type: string) => {
    cancelAnimationFrame(rafRef.current);
    setLevel(0);
    const v = videoRef.current;
    if (v) v.muted = false;
    if (phaseRef.current !== "recording") return; // dừng giữa chừng: bỏ lượt
    go("decoding");
    try {
      const ctx = ctxRef.current!;
      const data = await new Blob(chunksRef.current, { type }).arrayBuffer();
      bufferRef.current = await ctx.decodeAudioData(data);
      const n = take + 1;
      setTake(n);
      setDoneCount(wins.length);
      go("done");
      // Ghi sự kiện nền, không chờ, không chặn gì.
      void fetch(`/api/dub/${film.key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: wins.length, speakingSec, take: n }),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      setError("decode");
      go("armed");
    }
  };

  /** Video hết: dừng ghi (finish chạy trong onstop). Cũng dừng phát lại / phim gốc. */
  const onEnded = () => {
    const p = phaseRef.current;
    if (p === "recording") {
      if (recRef.current?.state === "recording") recRef.current.stop();
    } else if (p === "replay" || p === "original") {
      cancelAnimationFrame(rafRef.current);
      stopSources();
      resetVideo();
      go(bufferRef.current ? "done" : streamRef.current ? "armed" : "intro");
    }
  };

  const stopAll = () => {
    const p = phaseRef.current;
    cancelAnimationFrame(rafRef.current);
    stopSources();
    if (p === "recording") {
      go("armed"); // finish() thấy phase khác "recording" nên bỏ lượt dở
      if (recRef.current?.state === "recording") recRef.current.stop();
    } else {
      go(bufferRef.current ? "done" : streamRef.current ? "armed" : "intro");
    }
    resetVideo();
  };

  /** Xem lại: phim chạy, ở mỗi cửa sổ câu thoại thì tắt tiếng gốc và phát đúng đoạn giọng người học. */
  const replay = () => {
    const v = videoRef.current;
    const ctx = ctxRef.current;
    const buf = bufferRef.current;
    if (!v || !ctx || !buf) return;
    stopSources();
    resetVideo();
    void ctx.resume();
    go("replay");
    const schedule = () => {
      const base = ctx.currentTime - v.currentTime;
      sourcesRef.current = wins.flatMap((w) => {
        const from = w.start + offsetRef.current;
        if (from < 0 || from >= buf.duration) return [];
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.connect(ctx.destination);
        s.start(Math.max(ctx.currentTime, base + w.start), from, Math.min(w.end - w.start, buf.duration - from));
        return [s];
      });
    };
    v.addEventListener("playing", schedule, { once: true });
    startLoop();
    void v.play();
  };

  const busy = phase === "recording" || phase === "replay" || phase === "original";
  const shown = active >= 0 ? wins[active] : next >= 0 ? wins[next] : null;

  return (
    <div className="min-h-screen bg-[#0b2f2c] text-[#fbf5e6]">
      <style>{`[data-app-chrome]{display:none!important}
@keyframes dubPulse{0%,100%{box-shadow:0 0 0 0 rgba(220,180,97,.55)}50%{box-shadow:0 0 0 10px rgba(220,180,97,0)}}
.dub-live{animation:dubPulse 1.4s ease-out infinite}
@media (prefers-reduced-motion: reduce){.dub-live{animation:none}}`}</style>

      <header className="mx-auto flex max-w-3xl items-center gap-3 px-4 pt-4">
        <Link href={film.backHref} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-[#cfe9e2] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#dcb461]">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back
        </Link>
        <div className="ml-auto flex items-center gap-2 text-sm text-[#cfe9e2]">
          <Clapperboard className="h-4 w-4 text-[#dcb461]" aria-hidden />
          Dub the film
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-40 pt-4">
        <h1 className="font-serif text-3xl leading-tight sm:text-4xl">
          Be the voice of <span className="whitespace-nowrap">“{film.idiom}”</span>
        </h1>
        <p className="mt-2 max-w-prose text-[0.95rem] leading-relaxed text-[#cfe9e2]">
          The film plays. When a line lights up, the sound goes off and you say it. Then watch the film with your voice in it.
        </p>

        <div className="relative mt-5 overflow-hidden rounded-2xl bg-black ring-1 ring-white/10">
          <video
            ref={videoRef}
            src={videoUrl ?? undefined}
            poster={film.poster}
            playsInline
            preload="auto"
            onEnded={onEnded}
            className="block aspect-video w-full"
          />
          {shown && (phase === "recording" || phase === "replay") && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 pb-4 pt-10 sm:px-6 sm:pb-6">
              <div className="flex items-center gap-2 text-xs font-medium">
                {active >= 0 ? (
                  <span className={`inline-flex items-center gap-1.5 rounded-full bg-[#dcb461] px-2.5 py-1 text-[#0b2f2c] ${phase === "recording" ? "dub-live" : ""}`}>
                    <Mic className="h-3.5 w-3.5" aria-hidden />
                    {phase === "recording" ? "Your line" : "You"}
                  </span>
                ) : (
                  <span className="rounded-full bg-white/15 px-2.5 py-1 text-white/85">Get ready</span>
                )}
                {phase === "recording" && active >= 0 && (
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-white/20" aria-hidden>
                    <span className="block h-full rounded-full bg-[#8ff0dc] transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
                  </span>
                )}
              </div>
              <p aria-live="polite" className={`mt-2 font-serif leading-snug ${active >= 0 ? "text-2xl text-white sm:text-3xl" : "text-lg text-white/70 sm:text-xl"}`}>{shown.text}</p>
            </div>
          )}
          {phase === "loading" && !error && (
            <div className="absolute inset-0 grid place-items-center bg-black/50 text-sm text-white/80">Loading the film…</div>
          )}
          {phase === "decoding" && (
            <div className="absolute inset-0 grid place-items-center bg-black/50 text-sm text-white/80">Putting your voice in…</div>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-[#5a1f1f]/70 px-4 py-3 text-sm text-[#ffe3dc] ring-1 ring-[#ffb4a3]/30">
            {ERRORS[error]}
          </p>
        )}

        {wins.length > 0 && (
          <section className="mt-6" aria-label="Your lines">
            <h2 className="text-sm font-medium text-[#cfe9e2]">
              Your lines <span className="text-[#cfe9e2]/60">({wins.length})</span>
            </h2>
            <ol className="mt-2 space-y-2">
              {wins.map((w, i) => {
                const now = i === active && busy;
                const said = phase === "recording" ? i < doneCount : phase === "done" || phase === "replay";
                return (
                  <li
                    key={i}
                    className={`flex items-start gap-3 rounded-xl px-3.5 py-2.5 transition-colors ${now ? "bg-[#dcb461] text-[#0b2f2c]" : "bg-white/[.06]"}`}
                  >
                    <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${now ? "bg-[#0b2f2c] text-[#dcb461]" : said ? "bg-[#8ff0dc]/20 text-[#8ff0dc]" : "bg-white/10 text-white/70"}`}>
                      {said && !now ? <Check className="h-3.5 w-3.5" aria-label="Said" /> : i + 1}
                    </span>
                    <span className="font-serif text-[1.05rem] leading-snug">{w.text}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-white/10 bg-[#0b2f2c]/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-3">
          {phase === "intro" && (
            <>
              <DockButton onClick={watchOriginal} icon={<Play className="h-4 w-4" aria-hidden />} quiet>
                Watch the original
              </DockButton>
              <DockButton onClick={() => void turnOnMic()} icon={<Mic className="h-4 w-4" aria-hidden />}>
                Turn on the mic
              </DockButton>
            </>
          )}
          {phase === "armed" && (
            <>
              <DockButton onClick={watchOriginal} icon={<Play className="h-4 w-4" aria-hidden />} quiet>
                Watch the original
              </DockButton>
              <DockButton onClick={action} icon={<Clapperboard className="h-4 w-4" aria-hidden />}>
                Action!
              </DockButton>
            </>
          )}
          {busy && (
            <>
              <span className="text-sm text-[#cfe9e2]">
                {phase === "recording" ? `Recording · line ${Math.min(doneCount + (active >= 0 ? 1 : 0), wins.length) || 1} of ${wins.length}` : phase === "replay" ? "Your version" : "Original"}
              </span>
              <DockButton onClick={stopAll} icon={<Square className="h-4 w-4" aria-hidden />} quiet>
                Stop
              </DockButton>
            </>
          )}
          {phase === "done" && (
            <>
              <DockButton onClick={action} icon={<RotateCcw className="h-4 w-4" aria-hidden />} quiet>
                Try again
              </DockButton>
              <DockButton onClick={replay} icon={<Play className="h-4 w-4" aria-hidden />}>
                Watch your version
              </DockButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function DockButton({
  onClick,
  icon,
  children,
  quiet,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
  quiet?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-[0.95rem] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#dcb461] ${
        quiet ? "bg-white/10 text-[#fbf5e6] hover:bg-white/15" : "bg-[#dcb461] text-[#0b2f2c] hover:bg-[#e6c27a]"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
