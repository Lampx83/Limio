"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import SafeHtml from "@/components/SafeHtml";
import AudioLessonPlayer from "@/components/AudioLessonPlayer";
import AnswerBreakdown, { type ReviewItem } from "@/components/quiz/AnswerBreakdown";
import { QuestionInput } from "@/components/QuizPlayer";
import { plainToRichHtml } from "@/lib/richText";
import { quizAudioUrlOf } from "@/lib/quizAudio";
import { isSelfTestTitle } from "@/lib/selfTest";
import type { Question, Response } from "@/components/quiz/questionInputTypes";
import type { UiLang } from "@/lib/i18n/core";

export interface ReviewSessionItem {
  question: Question;
  quizTitle: string;
  /** 0 = câu vừa vào hàng đợi (chưa ôn lần nào). */
  reviewedCount: number;
}

interface Checked extends ReviewItem {
  isCorrect: boolean;
  explanation: string | null;
  intervalDays: number;
}

/** Câu trả lời đã đủ để gửi: chuỗi không rỗng, mảng không rỗng, ô kéo thả có ít nhất một token, số hợp lệ. */
export function hasAnswer(r: Response | null): boolean {
  if (r === null || r === undefined) return false;
  if (typeof r === "string") return r.trim() !== "";
  if (typeof r === "number") return Number.isFinite(r);
  if (Array.isArray(r)) return r.length > 0;
  return Object.keys(r.tokens ?? {}).length > 0;
}

const intervalText = (d: number) => (d <= 1 ? "vào ngày mai" : `sau ${d} ngày`);

/**
 * Phiên ôn câu làm sai (docs/tieu-chi/on-lai-cau-sai.md). Từng câu một: trả lời → "Kiểm tra" → máy chủ chấm, đổi lịch → hiện
 * đáp án và giải thích → "Câu tiếp theo". Dùng lại ô nhập của trình làm quiz và bảng đáp án của trang kết quả.
 */
export default function QuestionReviewSession({
  items,
  dueCount,
  lang,
}: {
  items: ReviewSessionItem[];
  dueCount: number;
  lang: UiLang;
}) {
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState<Response | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  // Một reviewId cho mỗi câu, giữ nguyên khi gửi lại (mất mạng, bấm đúp) để lượt ôn không bị tính hai lần.
  const reviewIds = useRef<Map<string, string>>(new Map());

  if (items.length === 0) {
    return (
      <div className="card mt-6 py-12 text-center" data-testid="review-empty">
        <p className="font-medium">Hôm nay chưa có câu nào cần ôn.</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Câu bạn làm sai trong bài kiểm tra và mini-test sẽ xuất hiện ở đây từ ngày hôm sau, rồi quay lại theo lịch cách quãng
          cho tới khi bạn nhớ chắc.
        </p>
        <Link href="/me/enrollments" className="btn-primary btn-sm mt-5 inline-flex">
          Về khoá học của tôi
        </Link>
      </div>
    );
  }

  if (idx >= items.length) {
    const rest = Math.max(0, dueCount - items.length);
    return (
      <div className="card mt-6 py-10 text-center" data-testid="review-done">
        <CheckCircle2 className="mx-auto text-success-600" size={36} aria-hidden />
        <p className="mt-3 text-lg font-semibold">Xong phiên ôn</p>
        <p className="mt-1 text-sm text-muted">
          Đúng {correct}/{items.length} câu. Câu nào chưa đúng sẽ hiện lại vào ngày mai.
        </p>
        <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
          {rest > 0 && (
            <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
              Ôn tiếp {rest} câu còn lại
            </button>
          )}
          <Link href="/me/enrollments" className={rest > 0 ? "btn-secondary" : "btn-primary"}>
            Về khoá học của tôi
          </Link>
        </div>
      </div>
    );
  }

  const cur = items[idx]!;
  const q = cur.question;
  const audio = quizAudioUrlOf(q.extra);

  function reviewIdFor(questionId: string): string {
    let id = reviewIds.current.get(questionId);
    if (!id) {
      id = crypto.randomUUID();
      reviewIds.current.set(questionId, id);
    }
    return id;
  }

  async function check() {
    if (busy || !hasAnswer(answer)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl("/api/me/on-tap/answer"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ questionId: q.id, reviewId: reviewIdFor(q.id), response: answer }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const j = await res.json();
      setChecked({
        type: j.type,
        options: j.options,
        meta: j.meta,
        yourResponse: answer,
        isCorrect: j.isCorrect === true,
        explanation: j.explanation ?? null,
        intervalDays: j.intervalDays,
      });
      if (j.isCorrect === true) setCorrect((n) => n + 1);
    } catch {
      setError("Chưa gửi được câu trả lời. Kiểm tra kết nối rồi bấm “Kiểm tra” lại.");
    } finally {
      setBusy(false);
    }
  }

  function next() {
    setChecked(null);
    setAnswer(null);
    setError(null);
    setIdx((i) => i + 1);
  }

  const pct = Math.round((idx / items.length) * 100);
  const last = idx === items.length - 1;

  return (
    <div className="mt-6" data-testid="review-session">
      <div className="mb-4">
        <div className="flex items-center justify-between text-sm text-muted">
          <span>
            Câu {idx + 1}/{items.length}
          </span>
          {dueCount > items.length && <span>Còn {dueCount - items.length} câu đến hạn ở các phiên sau</span>}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]" aria-hidden>
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <section className="card" key={q.id}>
        <p className="text-xs text-faint">
          {cur.quizTitle} · {cur.reviewedCount === 0 ? "Câu bạn vừa làm sai" : `Đã ôn ${cur.reviewedCount} lần`}
        </p>
        {audio && (
          <div className="mt-3" data-testid="review-audio">
            <AudioLessonPlayer url={audio} compact showTranscript={false} />
          </div>
        )}
        <SafeHtml html={plainToRichHtml(q.prompt)} className="prose mt-3 max-w-none dark:prose-invert" />

        <div className="mt-4">
          {checked ? (
            <AnswerBreakdown item={checked} lang={lang} />
          ) : (
            <QuestionInput
              question={q}
              answer={answer ? { response: answer, confidence: null } : undefined}
              onChange={setAnswer}
              onBlur={() => {}}
              letters={isSelfTestTitle(cur.quizTitle)}
            />
          )}
        </div>

        {checked && (
          <div
            className={checked.isCorrect ? "banner-success mt-4" : "banner-danger mt-4"}
            role="status"
            data-testid="review-result"
          >
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">
                {checked.isCorrect ? <CheckCircle2 size={18} aria-hidden /> : <XCircle size={18} aria-hidden />}
                {checked.isCorrect ? "Đúng rồi!" : "Chưa đúng."}
              </p>
              <p className="mt-1 text-sm">Câu này sẽ hiện lại {intervalText(checked.intervalDays)}.</p>
              {checked.explanation && (
                <SafeHtml html={plainToRichHtml(checked.explanation)} className="prose prose-sm mt-2 max-w-none dark:prose-invert" />
              )}
            </div>
          </div>
        )}

        {error && (
          <p className="banner-danger mt-4 text-sm" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          {checked ? (
            <button type="button" className="btn-primary w-full sm:w-auto" onClick={next} data-testid="review-next">
              {last ? "Xem kết quả" : "Câu tiếp theo"}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary w-full sm:w-auto"
              onClick={check}
              disabled={busy || !hasAnswer(answer)}
              data-testid="review-check"
            >
              {busy ? "Đang kiểm tra…" : "Kiểm tra"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
