"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Check, Loader2, Mic, RotateCcw, Square, Volume2, VolumeX } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";

/**
 * Phòng nói với Rosie (thầy 08/12/2026: «giống như giáo viên dạy nói speaking, dùng idiom nhiều, design đẹp»). Rosie hỏi, người
 * học bấm mic trả lời, máy chuyển chữ rồi Rosie đáp, chỉnh một điểm và gợi thành ngữ chưa dùng; thành ngữ dùng đúng thì sáng lên.
 * Rosie đọc lời mình bằng giọng của trình duyệt (không gửi gì đi). Hội thoại nhớ trong sessionStorage của thẻ trình duyệt này.
 */
type Idiom = { term: string; meaning: string };
type Line = { who: "rosie"; text: string } | { who: "learner"; text: string; better: string; coach: string; used: string[] };
type Saved = { lines: Line[]; used: string[]; voice: boolean };
type Phase = "intro" | "idle" | "recording" | "thinking";

const SERIF = "var(--font-idioms-serif, Georgia, 'Times New Roman', serif)";
const MAX_SECONDS = 60;
const ERRORS = {
  unauthorized: "Sign in again and come back to this page.",
  not_enrolled: "Join the course on limio.vn first, then come back.",
  no_speech: "I didn't catch anything. Hold the phone a little closer and try again.",
  audio_too_long: "That was a long one! Keep each answer under a minute.",
  quota: "We've talked a lot today. Let's carry on tomorrow.",
  mic: "I can't hear you: allow the microphone for limio.vn in your browser, then tap the mic again.",
  nomic: "This browser can't record. Try Chrome or Safari on your phone.",
  stt_failed: "Rosie couldn't hear that recording just now. Wait a moment and tap the mic again.",
  failed: "Something went wrong. Tap the mic and try again.",
} as const;
const errorOf = (status: number, code?: string): string =>
  code && code in ERRORS ? ERRORS[code as keyof typeof ERRORS] : status === 401 ? ERRORS.unauthorized : status === 402 || status === 429 ? ERRORS.quota : ERRORS.failed;

/** Tô thành ngữ của phòng trong một câu (khớp không phân biệt hoa thường, chừa đổi thì/ngôi nên chỉ tô cụm đúng nguyên văn). */
function Marked({ text, idioms }: { text: string; idioms: Idiom[] }) {
  const terms = idioms.map((i) => i.term).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]")).join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="rounded bg-transparent px-0.5 font-semibold text-[#8a5a12] underline decoration-[#dcb461] decoration-2 underline-offset-4">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").startsWith("en-US"));
  return voices.find((v) => /samantha|aria|jenny|ava|zira|female|google us english/i.test(v.name)) ?? voices[0] ?? null;
}

export default function TalkRoom({ book, lesson, theme, idioms }: { book: string; lesson: number; theme: string; idioms: Idiom[] }) {
  const key = `talk:${book}/${lesson}`;
  const [lines, setLines] = useState<Line[]>([]);
  const [used, setUsed] = useState<string[]>([]);
  const [voice, setVoice] = useState(true);
  const [phase, setPhase] = useState<Phase>("intro");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stopAll = useRef<() => void>(() => {});
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null") as Saved | null;
      if (saved?.lines?.length) {
        setLines(saved.lines);
        setUsed(saved.used ?? []);
        setVoice(saved.voice !== false);
        setPhase("idle");
      }
    } catch {}
  }, [key]);
  useEffect(() => {
    if (lines.length) sessionStorage.setItem(key, JSON.stringify({ lines, used, voice } satisfies Saved));
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [key, lines, used, voice]);
  useEffect(() => () => stopAll.current(), []);

  const speak = useCallback(
    (text: string, force = false) => {
      if ((!voice && !force) || typeof speechSynthesis === "undefined") return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      // Rosie 7 tuổi (thầy 08/12/2026: «đây là trẻ con mà bạn lại dùng giọng người lớn»): tạm nâng cao giọng nữ của máy cho giống trẻ con,
      // đến khi có giọng Rosie nhân bản từ phim LTX.
      u.rate = 1;
      u.pitch = 1.6;
      const v = pickVoice();
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    },
    [voice],
  );

  const history = (all: Line[]) => all.map((l) => ({ who: l.who, text: l.text }));

  async function start() {
    setError("");
    setPhase("thinking");
    const res = await fetch(`/api/talk/${book}/${lesson}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ history: [] }) }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { turn?: { reply: string }; error?: string };
    if (!res?.ok || !body.turn) {
      setError(errorOf(res?.status ?? 0, body.error));
      setPhase("intro");
      return;
    }
    setLines([{ who: "rosie", text: body.turn.reply }]);
    setPhase("idle");
    speak(body.turn.reply);
  }

  async function record() {
    setError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setError(ERRORS.nomic);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setError(ERRORS.mic);
    }
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    // mức tiếng cho vòng sáng quanh nút mic
    const ctx = new AudioContext();
    // tạo sau await getUserMedia nên Chrome có thể để ở trạng thái «suspended»: vòng sáng đứng yên dù mic vẫn thu
    void ctx.resume().catch(() => undefined);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Uint8Array(analyser.frequencyBinCount);
    let raf = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (const b of buf) peak = Math.max(peak, Math.abs(b - 128));
      setLevel(Math.min(1, peak / 64));
      raf = requestAnimationFrame(tick);
    };
    tick();
    const began = Date.now();
    const clock = setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 250);
    stopAll.current = () => {
      cancelAnimationFrame(raf);
      clearInterval(clock);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      setLevel(0);
    };
    rec.onstop = () => {
      stopAll.current();
      const ms = Date.now() - began;
      if (ms < 800) {
        setPhase("idle");
        return setError("Hold on a little longer: tap the mic, answer, then tap again to send.");
      }
      void send(new Blob(chunks, { type: rec.mimeType || type || "audio/webm" }));
    };
    recorder.current = rec;
    setSeconds(0);
    rec.start();
    setPhase("recording");
  }

  async function send(audio: Blob) {
    setPhase("thinking");
    const form = new FormData();
    form.append("file", new File([audio], `turn.${audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm"}`, { type: audio.type.split(";")[0] }));
    form.append("history", JSON.stringify(history(lines)));
    form.append("used", JSON.stringify(used));
    form.append("turn", String(lines.filter((l) => l.who === "learner").length));
    const res = await fetch(`/api/talk/${book}/${lesson}`, { method: "POST", body: form }).catch(() => null);
    const body = (await res?.json().catch(() => ({}))) as { turn?: { heard: string; better: string; coach: string; used: string[]; reply: string }; error?: string };
    if (!res?.ok || !body.turn) {
      setError(errorOf(res?.status ?? 0, body.error));
      setPhase("idle");
      return;
    }
    const t = body.turn;
    setLines((all) => [...all, { who: "learner", text: t.heard, better: t.better, coach: t.coach, used: t.used }, { who: "rosie", text: t.reply }]);
    setUsed((u) => [...u, ...t.used.filter((x) => !u.includes(x))]);
    setPhase("idle");
    speak(t.reply);
  }

  function restart() {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    sessionStorage.removeItem(key);
    setLines([]);
    setUsed([]);
    setError("");
    setPhase("intro");
  }

  const done = used.length;
  return (
    <div className="talk-room relative min-h-[100dvh] overflow-hidden bg-[#0d4f49] text-slate-900" style={{ backgroundImage: "radial-gradient(ellipse 70% 50% at 15% 0%, #1b8b78 0%, transparent 70%), radial-gradient(ellipse 50% 40% at 100% 100%, #0a3a36 0%, transparent 70%)" }}>
      <style>{`[data-app-chrome]{display:none!important}
@keyframes talkDot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.talk-dot{animation:talkDot 1.2s ease-in-out infinite}
@keyframes talkIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.talk-in{animation:talkIn .45s cubic-bezier(.2,.8,.2,1) both}
@media (prefers-reduced-motion:reduce){.talk-dot,.talk-in{animation:none}}`}</style>
      <div className="pointer-events-none absolute inset-0 opacity-[0.05]" style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 1px, transparent 1px 22px)" }} aria-hidden />

      <div className="relative mx-auto flex min-h-[100dvh] max-w-2xl flex-col px-4 pb-6 pt-5 sm:px-6">
        <header className="flex items-center gap-2 text-white sm:gap-3">
          <Link href={`/read/${book}`} className="shrink-0 rounded-full p-2 text-[#d8e8e4] hover:bg-white/10" aria-label="Back to the book">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <Image src="/brand/idioms/family-rosie.jpg" alt="" width={44} height={44} className="hidden h-11 w-11 shrink-0 rounded-full object-cover object-top ring-2 ring-[#dcb461] min-[380px]:block" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold leading-tight sm:text-xl" style={{ fontFamily: SERIF }}>Speak with Rosie</h1>
            <p className="truncate text-sm text-[#bfe0d9]">Lesson {lesson} · {theme}</p>
          </div>
          <button type="button" onClick={() => setVoice((v) => !v)} className="shrink-0 rounded-full p-2 text-[#d8e8e4] hover:bg-white/10" aria-pressed={voice} aria-label={voice ? "Turn Rosie's voice off" : "Turn Rosie's voice on"}>
            {voice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          {lines.length > 0 && (
            <button type="button" onClick={restart} className="shrink-0 rounded-full p-2 text-[#d8e8e4] hover:bg-white/10" aria-label="Start a new talk">
              <RotateCcw className="h-5 w-5" />
            </button>
          )}
        </header>

        {/* thành ngữ của bài: dùng đúng thì sáng vàng; bấm để xem nghĩa */}
        <section className="mt-5 rounded-2xl bg-white/[0.07] p-3 ring-1 ring-white/10" aria-label="Idioms to use">
          <div className="mb-2 flex items-baseline justify-between px-1 text-sm text-[#d8e8e4]">
            <span>Use these idioms when you answer</span>
            <span className="font-semibold text-[#f1d584]" aria-live="polite">{done} of {idioms.length}</span>
          </div>
          <ul className="flex flex-wrap gap-2">
            {idioms.map((i) => {
              const on = used.includes(i.term);
              return (
                <li key={i.term}>
                  <button
                    type="button"
                    onClick={() => setOpen((o) => (o === i.term ? null : i.term))}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors duration-500 ${on ? "bg-[#dcb461] font-semibold text-[#2f2108]" : "bg-[#0a3a36]/70 text-[#e7f5f1] ring-1 ring-[#8ff0dc]/35 hover:ring-[#8ff0dc]/70"}`}
                    aria-expanded={open === i.term}
                  >
                    {on && <Check className="h-3.5 w-3.5" aria-hidden />}
                    {i.term}
                  </button>
                </li>
              );
            })}
          </ul>
          {open && <p className="talk-in mt-2 px-1 text-sm text-[#d8e8e4]"><strong className="text-[#f1d584]">{open}</strong>: {idioms.find((i) => i.term === open)?.meaning}</p>}
        </section>

        {phase === "intro" && lines.length === 0 ? (
          <section className="talk-in mt-8 rounded-3xl bg-[#fbf6ea] p-6 text-center shadow-2xl shadow-black/30 sm:p-8">
            <Image src="/brand/idioms/family-rosie.jpg" alt="Rosie" width={112} height={112} className="mx-auto h-28 w-28 rounded-full object-cover object-top ring-4 ring-[#dcb461]/60" />
            <h2 className="mt-4 text-2xl font-semibold text-[#0d4f49]" style={{ fontFamily: SERIF }}>Let&apos;s talk!</h2>
            <p className="mx-auto mt-2 max-w-md leading-relaxed text-slate-700">
              I&apos;ll ask you questions about <em>{theme.toLowerCase()}</em>. Answer out loud, and try to use all {idioms.length} idioms. After each answer I&apos;ll give you one tip.
            </p>
            <button type="button" onClick={start} className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0d4f49] px-6 py-3 font-semibold text-white shadow-lg shadow-[#0d4f49]/30 hover:bg-[#0f5d56]">
              <Mic className="h-5 w-5" aria-hidden /> Start talking
            </button>
            <p className="mt-3 text-xs text-slate-500">Your voice is turned into text to reply to you, then deleted.</p>
          </section>
        ) : (
          <ol className="mt-6 flex flex-col gap-4" aria-live="polite">
            {lines.map((l, n) =>
              l.who === "rosie" ? (
                <li key={n} className="talk-in flex items-end gap-2">
                  <Image src="/brand/idioms/family-rosie.jpg" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full object-cover object-top ring-1 ring-[#dcb461]" />
                  <div className="relative max-w-[85%] rounded-2xl rounded-bl-sm bg-[#fbf6ea] px-4 py-3 text-[1.05rem] leading-relaxed shadow-lg shadow-black/20">
                    <Marked text={l.text} idioms={idioms} />
                    <button type="button" onClick={() => speak(l.text, true)} className="ml-2 inline-flex translate-y-0.5 rounded-full p-1 text-[#0d4f49]/70 hover:bg-[#0d4f49]/10" aria-label="Hear it again">
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ) : (
                <li key={n} className="talk-in flex flex-col items-end gap-2">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#1b8b78] px-4 py-3 text-[1.05rem] leading-relaxed text-white shadow-lg shadow-black/20">
                    <span className="mb-0.5 block text-xs text-[#c9efe6]">You said</span>
                    {l.text}
                  </div>
                  {(l.better || l.coach || l.used.length > 0) && (
                    <div className="w-full max-w-[92%] self-center rounded-2xl border-l-4 border-[#dcb461] bg-[#0a3a36]/80 px-4 py-3 text-[0.97rem] leading-relaxed text-[#e7f5f1] ring-1 ring-white/10">
                      {l.used.length > 0 && (
                        <p className="mb-1.5 flex flex-wrap gap-1.5">
                          {l.used.map((u) => (
                            <span key={u} className="inline-flex items-center gap-1 rounded-full bg-[#dcb461] px-2 py-0.5 text-xs font-semibold text-[#2f2108]"><Check className="h-3 w-3" aria-hidden />{u}</span>
                          ))}
                        </p>
                      )}
                      {l.better && (
                        <p>
                          <span className="font-semibold text-[#f1d584]">Say it like this: </span>
                          <Marked text={l.better} idioms={idioms} />
                          <button type="button" onClick={() => speak(l.better, true)} className="ml-1 inline-flex translate-y-0.5 rounded-full p-1 text-[#8ff0dc] hover:bg-white/10" aria-label="Hear this sentence">
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </p>
                      )}
                      {l.coach && <p className={l.better ? "mt-1.5 text-[#cfe6e1]" : "text-[#cfe6e1]"}>{l.coach}</p>}
                    </div>
                  )}
                </li>
              ),
            )}
            {phase === "thinking" && (
              <li className="flex items-end gap-2" aria-label="Rosie is thinking">
                <Image src="/brand/idioms/family-rosie.jpg" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full object-cover object-top ring-1 ring-[#dcb461]" />
                <div className="flex gap-1.5 rounded-2xl rounded-bl-sm bg-[#fbf6ea] px-4 py-4">
                  {[0, 1, 2].map((d) => <span key={d} className="talk-dot h-2 w-2 rounded-full bg-[#0d4f49]" style={{ animationDelay: `${d * 0.18}s` }} />)}
                </div>
              </li>
            )}
            {done === idioms.length && phase === "idle" && (
              <li className="talk-in self-center rounded-full bg-[#dcb461] px-4 py-2 text-sm font-semibold text-[#2f2108]">You used all {idioms.length} idioms. Keep talking to make them stick!</li>
            )}
          </ol>
        )}
        {error && <p className="talk-in mt-4 rounded-xl bg-[#9d3a24]/90 px-4 py-3 text-white" role="alert">{error}</p>}
        {/* chừa chỗ cho nút mic cố định ở đáy; scrollIntoView cuộn tới hết khoảng này nên câu cuối không bị nút che */}
        <div ref={bottom} className={phase !== "intro" || lines.length > 0 ? "h-48" : "h-0"} aria-hidden />
      </div>

      {/* nút mic: bấm để nói, bấm lần nữa để gửi */}
      {(phase !== "intro" || lines.length > 0) && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#0a3a36] via-[#0a3a36]/95 to-transparent pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-8">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-2">
            <button
              type="button"
              disabled={phase === "thinking"}
              onClick={() => (phase === "recording" ? recorder.current?.stop() : void record())}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full shadow-2xl transition-colors disabled:opacity-60 ${phase === "recording" ? "bg-[#e0674a] text-white" : "bg-[#dcb461] text-[#2f2108] hover:bg-[#e7c477]"}`}
              aria-label={phase === "recording" ? "Stop and send" : "Tap and answer Rosie"}
            >
              {phase === "recording" && <span className="absolute inset-0 rounded-full bg-[#e0674a]/40" style={{ transform: `scale(${1 + level * 0.6})`, transition: "transform 80ms linear" }} aria-hidden />}
              {phase === "thinking" ? <Loader2 className="relative h-8 w-8 animate-spin" /> : phase === "recording" ? <Square className="relative h-7 w-7 fill-current" /> : <Mic className="relative h-9 w-9" />}
            </button>
            <p className="text-sm text-[#d8e8e4]" aria-live="polite">
              {phase === "recording" ? `Listening… ${seconds}s · tap to send` : phase === "thinking" ? (lines.length === 0 ? "Rosie is getting ready…" : "Rosie is listening to your answer…") : "Tap the mic and answer Rosie"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
