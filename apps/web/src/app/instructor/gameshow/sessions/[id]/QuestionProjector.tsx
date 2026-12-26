"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import type { QuestionResult } from "@/lib/gameshow/results";
import { formatRate } from "@/lib/gameshow/resultsView";

/** Cỡ chữ nhỏ nhất so với cỡ gốc; dài hơn nữa thì cuộn, vì chữ nhỏ quá cuối lớp không đọc được. */
const MIN_FIT = 0.5;

/**
 * Chiếu riêng một câu cho cả lớp xem để chữa bài. Mở ra chỉ có câu hỏi và phương án; bấm "Hiện đáp án" mới hiện đáp án
 * đúng và số người chọn, sang câu khác thì lại giấu. Không hiện tên người chơi.
 *
 * Trình duyệt không cho toàn màn hình (vd. iPhone) thì lớp phủ vẫn che kín cửa sổ.
 */
export function QuestionProjector({
  questions,
  index,
  onIndex,
  onClose,
}: {
  /** Theo đúng thứ tự đang sắp xếp ở danh sách. */
  questions: QuestionResult[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const revealButton = useRef<HTMLButtonElement>(null);
  const [revealed, setRevealed] = useState(false);
  const q = questions[index]!;

  const go = useCallback(
    (to: number) => {
      if (to < 0 || to >= questions.length) return;
      setRevealed(false);
      onIndex(to);
    },
    [questions.length, onIndex],
  );

  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = frame.current!;
    const opener = document.activeElement as HTMLElement | null;
    // Focus sẵn để phím cách / Enter bật tắt đáp án.
    revealButton.current?.focus();

    // Esc lúc toàn màn hình do trình duyệt giữ, trang chỉ biết qua sự kiện này.
    let wasFullscreen = false;
    const onChange = () => {
      if (document.fullscreenElement === el) wasFullscreen = true;
      else if (wasFullscreen) close.current();
    };
    document.addEventListener("fullscreenchange", onChange);
    el.requestFullscreen?.().catch(() => {});

    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  // Câu dài thì thu chữ lại cho đề và mọi phương án nằm gọn một màn hình.
  useLayoutEffect(() => {
    const el = viewport.current!;
    const fit = () => {
      let scale = 1;
      el.style.setProperty("--fit", "1");
      while (el.scrollHeight > el.clientHeight && scale > MIN_FIT) {
        scale = Math.max(MIN_FIT, scale - 0.05);
        el.style.setProperty("--fit", String(scale));
      }
      el.scrollTop = 0;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // PageUp/PageDown là phím của bút trình chiếu.
      if (e.key === "Escape") close.current();
      else if (e.key === "ArrowRight" || e.key === "PageDown") go(index + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(index - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  return createPortal(
    <div
      ref={frame}
      role="dialog"
      aria-modal="true"
      aria-label={`Câu ${q.number}`}
      className="fixed inset-0 z-[100] flex flex-col bg-[rgb(var(--surface))] text-[rgb(var(--text))]"
    >
      <div className="flex items-center justify-between gap-4 px-5 pt-4 sm:px-10 sm:pt-6">
        <p className="text-lg font-semibold text-[rgb(var(--text-muted))] sm:text-2xl">Câu {q.number}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="rounded-full p-2 text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-muted))]"
        >
          <X className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>

      <div ref={viewport} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-10">
        <div className="mx-auto my-auto w-full max-w-[1500px]">
          <p className="whitespace-pre-line break-words text-[length:calc(clamp(1.375rem,3vw,3.25rem)*var(--fit,1))] font-bold leading-snug">{q.prompt}</p>
          <ul className="mt-[clamp(1rem,3vh,2.5rem)] space-y-[clamp(0.5rem,1.6vh,1.25rem)]">
            {q.options.map((o) => {
              const right = revealed && o.isCorrect;
              const share = q.answeredCount ? (o.count / q.answeredCount) * 100 : 0;
              return (
                <li
                  key={o.letter}
                  className={`relative overflow-hidden rounded-2xl border-2 ${
                    right ? "border-success-500" : "border-[rgb(var(--border))]"
                  }`}
                >
                  {revealed && (
                    <div
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 ${right ? "bg-success-500/20" : "bg-gray-400/20"}`}
                      style={{ width: `${share}%` }}
                    />
                  )}
                  <div className="relative flex items-center gap-4 px-5 py-[clamp(0.625rem,1.8vh,1.25rem)] text-[length:calc(clamp(1.125rem,2.1vw,2.25rem)*var(--fit,1))] leading-snug">
                    <span className="min-w-0 flex-1 whitespace-pre-line break-words">{o.letter}. {o.label}</span>
                    {/* Chừa sẵn chỗ để hiện đáp án không làm chữ xuống dòng lại. */}
                    <span className="flex min-w-[6.5em] flex-none items-center justify-end gap-2 whitespace-nowrap tabular-nums">
                      {right && (
                        <Check className="h-[1.2em] w-[1.2em] flex-none text-success-700 dark:text-emerald-300" aria-label="Đáp án đúng" />
                      )}
                      {revealed && <span className={right ? "font-bold" : ""}>{o.count} người</span>}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-4 sm:px-10 sm:pb-6">
        <p className="text-base text-[rgb(var(--text-muted))] sm:text-xl" aria-live="polite">
          {revealed && `${formatRate(q.correctRate)} đúng trên ${q.answeredCount} người trả lời`}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className="btn-secondary" aria-label="Câu trước">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button ref={revealButton} type="button" onClick={() => setRevealed((v) => !v)} className="btn-primary">
            {revealed ? "Ẩn đáp án" : "Hiện đáp án"}
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            disabled={index === questions.length - 1}
            className="btn-secondary"
            aria-label="Câu sau"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
