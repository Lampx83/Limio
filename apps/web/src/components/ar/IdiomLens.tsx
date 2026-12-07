"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { frameUrls, stepFrame } from "@/lib/ar/turntable";
import { coverPoint, quadMatrix3d, type Quad } from "@/lib/ar/geometry";
import type { ArCard } from "@/lib/ar/cards";
import { startMindArEngine, type ArPose, type StartEngine } from "./engine";
import "./ar.css";

export interface LensLesson {
  lessonId: string;
  title: string;
  mind: string;
  /** Xếp đúng thứ tự tranh trong tệp nhận diện; `null` = tranh không còn thành ngữ tương ứng. */
  cards: (ArCard | null)[];
}

/** Bề rộng quy ước của lớp đè; chiều cao theo tỉ lệ tranh, `matrix3d` kéo cả lớp vào đúng chỗ. */
const LAYER = 1000;

/** Nhân vật 3D xoay tự động trên tranh: các khung dựng sẵn đổi liên tục, không cần thư viện 3D. */
function SpinLayer({ spin, label }: { spin: NonNullable<ArCard["spin"]>; label: string }) {
  const urls = useMemo(() => frameUrls(spin.base, spin.frames, spin.ext), [spin]);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    urls.forEach((u) => (new Image().src = u));
    const timer = setInterval(() => setFrame((f) => stepFrame(f, 1, spin.frames)), 90);
    return () => clearInterval(timer);
  }, [urls, spin.frames]);
  // eslint-disable-next-line @next/next/no-img-element -- khung hình dựng sẵn, đổi liên tục khi quay
  return <img className="ar-spin" data-ar-spin src={urls[frame]} alt={label} draggable={false} />;
}

/** «Ống kính thành ngữ» (docs/tieu-chi/ar-sach.md): chĩa camera vào tranh trong sách, phim hoặc nghĩa hiện ngay trên tranh. */
export default function IdiomLens({ courseId, lessons, start = startMindArEngine }: { courseId: string; lessons: LensLesson[]; start?: StartEngine }) {
  const t = useT();
  const [lesson, setLesson] = useState(0);
  const [status, setStatus] = useState<"idle" | "starting" | "on">("idle");
  const [error, setError] = useState<"blocked" | "failed" | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [seen, setSeen] = useState(false);
  const [sound, setSound] = useState(false);
  const camera = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const voice = useRef<HTMLAudioElement>(null);
  const engine = useRef<{ stop: () => void } | null>(null);
  /** Lượt mở camera hiện hành: kết quả của lượt cũ về muộn thì bị tắt ngay. */
  const turn = useRef<object | null>(null);
  const shown = useRef<{ target: number | null; visible: boolean }>({ target: null, visible: false });
  const soundOn = useRef(false);
  const reported = useRef(new Set<string>());

  const current = lessons[lesson]!;
  const card = active === null ? null : current.cards[active] ?? null;

  const release = () => {
    turn.current = null;
    engine.current?.stop();
    engine.current = null;
    film.current?.pause();
    shown.current = { target: null, visible: false };
  };
  useEffect(() => release, []);

  const report = (at: LensLesson, found: ArCard) => {
    const key = found.itemId;
    if (reported.current.has(key)) return;
    reported.current.add(key);
    // Ghi nhận không được chặn hay làm chậm việc xem.
    void fetch(`/api/courses/${courseId}/ar/found`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lessonId: at.lessonId, itemId: found.itemId, film: Boolean(found.film) }),
    }).catch(() => reported.current.delete(key));
  };

  const place = (pose: ArPose) => {
    const box = stage.current!;
    const height = Math.round((LAYER * pose.markerHeight) / pose.markerWidth);
    const quad = pose.quad.map((p) => coverPoint(p, pose.inputWidth, pose.inputHeight, box.clientWidth, box.clientHeight)) as Quad;
    const css = quadMatrix3d(LAYER, height, quad);
    if (!css) return false;
    Object.assign(overlay.current!.style, { width: `${LAYER}px`, height: `${height}px`, transform: css });
    return true;
  };

  const pose = (at: LensLesson, target: number, next: ArPose | null) => {
    const found = at.cards[target];
    if (!found) return;
    const player = film.current!;
    if (!next) {
      if (shown.current.target !== target) return;
      shown.current.visible = false;
      setSeen(false);
      player.pause();
      return;
    }
    if (!place(next)) return;
    const changed = shown.current.target !== target;
    const wasVisible = shown.current.visible;
    shown.current = { target, visible: true };
    if (changed) {
      setActive(target);
      voice.current?.pause();
      player.pause();
      if (found.film && !found.spin) player.src = found.film.src;
      else player.removeAttribute("src");
      player.muted = !soundOn.current;
      report(at, found);
    }
    if (changed || !wasVisible) {
      setSeen(true);
      if (found.film && !found.spin) void player.play()?.catch(() => undefined);
    }
  };

  const open = async (index: number) => {
    release();
    const mine = {};
    turn.current = mine;
    const at = lessons[index]!;
    setActive(null);
    setSeen(false);
    setError(null);
    setStatus("starting");
    try {
      const handle = await start({
        video: camera.current!,
        mind: at.mind,
        onPose: (target, next) => turn.current === mine && pose(at, target, next),
        onResize: () => turn.current === mine && void open(index),
      });
      if (turn.current !== mine) return handle.stop();
      engine.current = handle;
      setStatus("on");
    } catch (e) {
      if (turn.current !== mine) return;
      setStatus("idle");
      setError((e as Error)?.name === "NotAllowedError" ? "blocked" : "failed");
    }
  };

  const close = () => {
    release();
    setStatus("idle");
    setActive(null);
    setSeen(false);
  };

  const pick = (index: number) => {
    if (index === lesson) return;
    setLesson(index);
    setActive(null);
    setSeen(false);
    if (status !== "idle") void open(index);
  };

  const toggleSound = () => {
    soundOn.current = !soundOn.current;
    setSound(soundOn.current);
    const player = film.current!;
    player.muted = !soundOn.current;
    if (soundOn.current) void player.play()?.catch(() => undefined);
  };

  const hear = (url: string) => {
    const audio = voice.current!;
    audio.src = url;
    void audio.play()?.catch(() => undefined);
  };

  return (
    <div className="ar">
      <nav className="flex flex-wrap gap-2">
        {lessons.map((l, i) => (
          <button key={l.lessonId} type="button" className={i === lesson ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"} aria-pressed={i === lesson} onClick={() => pick(i)}>
            {l.title}
          </button>
        ))}
      </nav>

      <div className="ar-stage mt-3" ref={stage} data-on={status === "on" || undefined}>
        <video ref={camera} className="ar-camera" playsInline muted autoPlay />
        <div ref={overlay} className="ar-overlay" data-ar-overlay hidden={!seen}>
          <video ref={film} className="ar-film" data-ar-film playsInline loop preload="auto" hidden={!card?.film || !!card.spin}>
            {card?.film?.captions && <track key={card.film.captions} kind="captions" src={card.film.captions} srcLang="en" default />}
          </video>
          {card?.spin && <SpinLayer spin={card.spin} label={card.term} />}
          {card && !card.film && !card.spin && (
            <div className="ar-card">
              <strong>{card.term}</strong>
              <span>{card.meaning}</span>
            </div>
          )}
        </div>
        {status !== "on" && (
          <div className="ar-cover">
            <button type="button" className="btn btn-primary" disabled={status === "starting"} onClick={() => void open(lesson)}>
              {status === "starting" ? t("practice.ar.starting") : t("practice.ar.start")}
            </button>
          </div>
        )}
      </div>
      <audio ref={voice} />

      {error && (
        <p role="alert" className="banner-warning mt-3">
          {t(error === "blocked" ? "practice.ar.blocked" : "practice.ar.failed")}
        </p>
      )}

      <div className="mt-3" data-testid="ar-panel" aria-live="polite">
        {card ? (
          <>
            <p className="text-h3">{card.term}</p>
            <p className="text-body">{card.meaning}</p>
            {card.example && <p className="text-meta text-muted mt-1">{card.example}</p>}
          </>
        ) : (
          status === "on" && <p className="text-meta text-muted">{t("practice.ar.scan")}</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {card?.film && !card.spin && (
          <button type="button" className="btn btn-secondary" onClick={toggleSound}>
            {t(sound ? "practice.ar.soundOff" : "practice.ar.soundOn")}
          </button>
        )}
        {card?.audioUrl && (
          <button type="button" className="btn btn-secondary" onClick={() => hear(card.audioUrl!)}>
            {t("practice.ar.hear")}
          </button>
        )}
        {status === "on" && (
          <button type="button" className="btn btn-ghost" onClick={close}>
            {t("practice.ar.stop")}
          </button>
        )}
      </div>
    </div>
  );
}
