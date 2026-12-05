"use client";

/**
 * Native <video> player that pauses at cuepoints and forces a quiz pass
 * before allowing the learner to continue.
 *
 * Behavior:
 *   - timeupdate: when currentTime first crosses an unpassed cuepoint,
 *     pause + show overlay with the cuepoint quiz's questions.
 *   - seeking: if the learner seeks PAST an unpassed cuepoint, snap
 *     them back to that cuepoint's atSec.
 *   - overlay submit: POST to /api/quizzes/[quizId]/inline-grade.
 *     If allCorrect → mark cuepoint passed in local state (and the
 *     server emitted `video.cuepoint.passed`), close overlay, resume.
 *     If not → highlight wrong rows, allow retry without re-pause.
 *
 * Limitations (MVP):
 *   - Provider iframes (YouTube/Vimeo/...) are NOT supported here —
 *     the parent component should only mount this for native files.
 *   - Inline overlay supports MCQ + true_false only. Other question
 *     types render a "open quiz fullscreen" link (TODO).
 *   - Cuepoint pass state is in-memory: a page reload re-prompts.
 *     Persisting per learner across sessions is a follow-up.
 */

import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { apiUrl } from "@/lib/apiUrl";
import SafeHtml from "@/components/SafeHtml";
import { plainToRichHtml } from "@/lib/richText";
import { useT } from "@/lib/i18n/client";
import type { CaptionTrack } from "@/lib/captions";

export interface Cuepoint {
  atSec: number;
  quizId: string;
}

interface LearnerOption {
  id: string;
  label: string;
  orderIndex: number;
}
interface LearnerQuestion {
  id: string;
  type: string;
  prompt: string;
  options: LearnerOption[];
}
interface LearnerQuiz {
  id: string;
  title: string;
  description: string | null;
  questions: LearnerQuestion[];
}

interface ActiveCuepoint {
  cuepoint: Cuepoint;
  quiz: LearnerQuiz;
  startedAt: number;
  attemptCount: number;
}

interface Props {
  /** Source URL — same-origin path or absolute http(s). */
  url: string;
  /** Ảnh bìa hiện trước khi phát. */
  poster?: string;
  /** Cuepoints in any order; we sort & dedupe internally. */
  cuepoints: Cuepoint[];
  /** Owning ContentItem id — sent in the cuepoint event payload. */
  contentItemId: string;
  /** Lesson the video is in — sent in the cuepoint event payload. */
  lessonId: string;
  /** Phụ đề `.vtt` tuỳ chọn — bật/tắt bằng nút CC của trình duyệt, mặc định tắt. */
  caption?: CaptionTrack | null;
}

export default function VideoWithCuepoints({
  caption,
  poster,
  url,
  cuepoints,
  contentItemId,
  lessonId,
}: Props) {
  const tx = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  // Remembered mute state from before the cuepoint fired. While the overlay is
  // active we force the element muted as a belt-and-suspenders against audio
  // leaking past the pause (browser timeupdate is coarse ~250ms, and on some
  // engines pause() doesn't flush the audio buffer instantly). Restored when
  // the learner clears the cuepoint and we resume playback.
  const wasMutedRef = useRef<boolean>(false);
  // Sorted cuepoints (defensive — instructor UI sorts on save, but the
  // payload is plain JSON so we can't trust ordering at read time).
  const sortedCuepoints = [...cuepoints].sort((a, b) => a.atSec - b.atSec);

  // Cuepoints the learner has already cleared in this session.
  const [passed, setPassed] = useState<Set<number>>(new Set());
  // Currently-shown overlay (null = none active).
  const [active, setActive] = useState<ActiveCuepoint | null>(null);
  // Cached quiz payloads keyed by quizId. Populated lazily on first hit.
  const quizCacheRef = useRef<Map<string, LearnerQuiz>>(new Map());
  // Per-question selections in the active overlay.
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, "correct" | "wrong"> | null>(
    null,
  );

  /** Returns the next cuepoint at-or-after `t` that hasn't been passed. */
  function nextPendingCuepoint(t: number): Cuepoint | null {
    for (const c of sortedCuepoints) {
      if (passed.has(c.atSec)) continue;
      if (c.atSec <= t) return c;
    }
    return null;
  }

  async function loadQuiz(quizId: string): Promise<LearnerQuiz | null> {
    const cached = quizCacheRef.current.get(quizId);
    if (cached) return cached;
    try {
      const res = await fetch(apiUrl(`/api/quizzes/${quizId}/learner`));
      if (!res.ok) return null;
      const data = (await res.json()) as { quiz: LearnerQuiz };
      quizCacheRef.current.set(quizId, data.quiz);
      return data.quiz;
    } catch {
      return null;
    }
  }

  async function triggerCuepoint(cp: Cuepoint) {
    const v = videoRef.current;
    if (!v) return;
    // Stop playback. Three layers because a bare pause() has proven leaky in
    // production:
    //   1. pause() — the official stop.
    //   2. snap currentTime back to cp.atSec — timeupdate fires every ~250ms so
    //      the element may have drifted ~0.1–0.3s past the cuepoint by the time
    //      we handle it; without snapping, any decoded-but-unplayed audio
    //      buffered ahead keeps coming out of the speakers.
    //   3. force-mute (remember prior state so we can restore it on resume).
    //      Defensive: some engines retain the audio output for a tick after
    //      pause() returns, especially under hardware-accelerated playback.
    v.pause();
    v.currentTime = cp.atSec;
    wasMutedRef.current = v.muted;
    v.muted = true;
    const quiz = await loadQuiz(cp.quizId);
    if (!quiz) {
      toast.error(tx("learn.cue.loadFailed"));
      // Mark passed so we don't re-trigger this cuepoint forever.
      setPassed((p) => new Set(p).add(cp.atSec));
      // Restore mute before resuming so we don't leave the player silent.
      v.muted = wasMutedRef.current;
      v.play().catch(() => {});
      return;
    }
    setActive({
      cuepoint: cp,
      quiz,
      startedAt: Date.now(),
      attemptCount: 0,
    });
    setSelections({});
    setFeedback(null);
  }

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    function onTimeUpdate() {
      if (!v) return;
      if (active) return;
      const cp = nextPendingCuepoint(v.currentTime);
      if (cp) void triggerCuepoint(cp);
    }
    function onSeeking() {
      if (!v) return;
      // If learner seeks past an unpassed cuepoint, snap back.
      const target = v.currentTime;
      const blocking = sortedCuepoints.find(
        (c) => !passed.has(c.atSec) && c.atSec < target,
      );
      if (blocking) {
        v.currentTime = blocking.atSec;
        if (!active) void triggerCuepoint(blocking);
      }
    }
    // Belt-and-suspenders for the audio-leak bug: if anything tries to start
    // playback while the cuepoint overlay is up (fullscreen native controls,
    // PiP toggle, Safari restoring playback after a route change), slam the
    // brakes back on immediately and re-mute.
    function onPlay() {
      if (!v) return;
      if (active) {
        v.pause();
        v.muted = true;
      }
    }

    v.addEventListener("timeupdate", onTimeUpdate);
    v.addEventListener("seeking", onSeeking);
    v.addEventListener("play", onPlay);
    return () => {
      v.removeEventListener("timeupdate", onTimeUpdate);
      v.removeEventListener("seeking", onSeeking);
      v.removeEventListener("play", onPlay);
    };
    // We deliberately depend on `passed` so re-binding picks up the latest
    // set; `active` so we don't re-trigger while overlay open.
  }, [passed, active, sortedCuepoints]);

  function toggleSelection(qid: string, optionId: string, single: boolean) {
    setSelections((prev) => {
      const current = prev[qid] ?? [];
      if (single) return { ...prev, [qid]: [optionId] };
      return current.includes(optionId)
        ? { ...prev, [qid]: current.filter((x) => x !== optionId) }
        : { ...prev, [qid]: [...current, optionId] };
    });
  }

  async function submitOverlay() {
    if (!active) return;
    const v = videoRef.current;
    setGrading(true);
    setFeedback(null);
    const responses = active.quiz.questions
      .filter((q) => q.type === "mcq" || q.type === "true_false")
      .map((q) => ({
        questionId: q.id,
        // gradeAnswer expects array of selected option ids for mcq/true_false.
        response: selections[q.id] ?? [],
      }));
    if (responses.length === 0) {
      // Quiz has no auto-gradable questions — nothing to validate, let them through.
      setGrading(false);
      setPassed((p) => new Set(p).add(active.cuepoint.atSec));
      setActive(null);
      if (v) {
        // Restore the learner's original mute preference before resuming.
        v.muted = wasMutedRef.current;
        v.play().catch(() => {});
      }
      return;
    }
    const nextAttemptCount = active.attemptCount + 1;
    let res: Response;
    try {
      res = await fetch(apiUrl(`/api/quizzes/${active.quiz.id}/inline-grade`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          responses,
          context: {
            contentItemId,
            lessonId,
            atSec: active.cuepoint.atSec,
            attemptCount: nextAttemptCount,
            totalDurationMs: Date.now() - active.startedAt,
          },
        }),
      });
    } catch (err) {
      console.error("[VideoWithCuepoints] inline-grade network", err);
      setGrading(false);
      toast.error(tx("learn.cue.network"));
      return;
    }
    setGrading(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(tx("learn.cue.gradeError", { error: (d as { error?: string }).error ?? res.status }));
      return;
    }
    const data = (await res.json()) as {
      results: Array<{ questionId: string; isCorrect: boolean }>;
      allCorrect: boolean;
    };
    const fb: Record<string, "correct" | "wrong"> = {};
    for (const r of data.results) fb[r.questionId] = r.isCorrect ? "correct" : "wrong";
    setFeedback(fb);

    if (data.allCorrect) {
      toast.success(tx("learn.cue.correct"));
      setPassed((p) => new Set(p).add(active.cuepoint.atSec));
      setActive(null);
      if (v) {
        // Restore the learner's original mute preference before resuming.
        v.muted = wasMutedRef.current;
        v.play().catch(() => {});
      }
    } else {
      toast.error(tx("learn.cue.wrongToast"));
      // Bump attempt count; learner can re-submit.
      setActive({ ...active, attemptCount: nextAttemptCount });
    }
  }

  return (
    <div className="relative">
      <video
        ref={videoRef}
        src={url}
        poster={poster}
        controls
        // While the overlay is up, lock the native controls out completely so
        // the learner can't tap Play through the backdrop or hit Space-bar
        // shortcuts to resume playback (which would also unmute the audio
        // we force-muted in triggerCuepoint).
        tabIndex={active ? -1 : 0}
        style={active ? { pointerEvents: "none" } : undefined}
        className="aspect-video w-full rounded-xl bg-black shadow-card"
        preload="metadata"
      >
        {caption && (
          <track kind="subtitles" src={caption.src} srcLang={caption.srcLang} label={caption.label} />
        )}
      </video>
      {sortedCuepoints.length > 0 && (
        <p className="mt-1 text-[11px] text-faint">
          {tx("reader.video.cuepoints", { n: sortedCuepoints.length })}
        </p>
      )}
      {active && (
        <CuepointOverlay
          quiz={active.quiz}
          atSec={active.cuepoint.atSec}
          attemptCount={active.attemptCount}
          selections={selections}
          feedback={feedback}
          grading={grading}
          onToggle={toggleSelection}
          onSubmit={submitOverlay}
        />
      )}
    </div>
  );
}

function CuepointOverlay({
  quiz,
  atSec,
  attemptCount,
  selections,
  feedback,
  grading,
  onToggle,
  onSubmit,
}: {
  quiz: LearnerQuiz;
  atSec: number;
  attemptCount: number;
  selections: Record<string, string[]>;
  feedback: Record<string, "correct" | "wrong"> | null;
  grading: boolean;
  onToggle: (qid: string, optionId: string, single: boolean) => void;
  onSubmit: () => void;
}) {
  const tx = useT();
  const mm = String(Math.floor(atSec / 60)).padStart(2, "0");
  const ss = String(Math.floor(atSec % 60)).padStart(2, "0");

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-full w-full max-w-2xl flex-col rounded-xl border border-token bg-[rgb(var(--surface))] shadow-card-hover">
        <div className="border-b border-token px-5 pb-3 pt-5">
          <header className="flex items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold">{quiz.title}</h3>
            <span className="font-mono text-xs text-muted">@ {mm}:{ss}</span>
          </header>
          {quiz.description && (
            <p className="mt-1 text-sm text-muted">{quiz.description}</p>
          )}
          <p className="mt-2 text-xs text-muted">
            {tx("learn.cue.answerAll")}
            {attemptCount > 0 && (
              <span> {tx("learn.cue.attempt", { n: attemptCount })}</span>
            )}
          </p>
        </div>

        <ul className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {quiz.questions.map((q, idx) => {
            const supported = q.type === "mcq" || q.type === "true_false";
            const single = q.type === "true_false";
            const fb = feedback?.[q.id];
            return (
              <li
                key={q.id}
                className={`rounded-lg border p-3 ${
                  fb === "correct"
                    ? "border-success-500 bg-success-50"
                    : fb === "wrong"
                      ? "border-danger-500 bg-danger-50"
                      : "border-token"
                }`}
              >
                <div className="flex gap-1 text-sm font-medium">
                  <span className="text-faint">{idx + 1}.</span>
                  <SafeHtml
                    html={plainToRichHtml(q.prompt)}
                    className="prose prose-sm flex-1 max-w-none dark:prose-invert"
                  />
                </div>
                {supported ? (
                  <div className="mt-2 space-y-1.5">
                    {q.options.map((o) => {
                      const checked = (selections[q.id] ?? []).includes(o.id);
                      return (
                        <label
                          key={o.id}
                          className="flex cursor-pointer items-center gap-2 rounded border border-token bg-[rgb(var(--surface))] px-3 py-2 text-sm hover:bg-brand-soft"
                        >
                          <input
                            type={single ? "radio" : "checkbox"}
                            name={q.id}
                            checked={checked}
                            onChange={() => onToggle(q.id, o.id, single)}
                          />
                          <SafeHtml
                            html={plainToRichHtml(o.label)}
                            className="prose prose-sm max-w-none dark:prose-invert"
                          />
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 rounded border border-accent-200 bg-accent-50 px-3 py-2 text-xs text-accent-700">
                    {tx("learn.cue.unsupported", { type: q.type })}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-token px-5 py-3">
          {feedback && Object.values(feedback).some((f) => f === "wrong") && (
            <p className="mr-auto text-sm font-medium text-danger-700">
              {tx("learn.cue.wrongToast")}
            </p>
          )}
          <button
            type="button"
            data-view-keep
            disabled={grading}
            onClick={onSubmit}
            className="btn-primary btn-sm"
          >
            {grading ? tx("learn.cue.grading") : feedback ? tx("learn.cue.retry") : tx("learn.cue.answer")}
          </button>
        </div>
      </div>
    </div>
  );
}
