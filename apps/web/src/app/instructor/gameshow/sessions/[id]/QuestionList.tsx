"use client";

import { useState } from "react";
import { Check, Maximize2 } from "lucide-react";
import type { QuestionResult } from "@/lib/gameshow/results";
import { formatRate, formatSeconds, mostWrongFirst } from "@/lib/gameshow/resultsView";
import { QuestionProjector } from "./QuestionProjector";

/** Danh sách "Từng câu": đổi cách sắp xếp và chiếu riêng một câu để chữa bài. */
export function QuestionList({ questions }: { questions: QuestionResult[] }) {
  const [mostWrong, setMostWrong] = useState(false);
  const [projecting, setProjecting] = useState<number | null>(null);
  const shown = mostWrong ? mostWrongFirst(questions) : questions;

  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-h3">Từng câu</h2>
        {questions.length > 1 && (
          <div role="group" aria-label="Sắp xếp câu hỏi" className="tool-segmented">
            <button type="button" aria-pressed={!mostWrong} onClick={() => setMostWrong(false)}>Theo thứ tự</button>
            <button type="button" aria-pressed={mostWrong} onClick={() => setMostWrong(true)}>Sai nhiều nhất</button>
          </div>
        )}
      </div>
      <ol className="mt-3 space-y-3">
        {shown.map((q, i) => <QuestionCard key={q.number} q={q} onProject={() => setProjecting(i)} />)}
      </ol>
      {projecting !== null && (
        <QuestionProjector questions={shown} index={projecting} onIndex={setProjecting} onClose={() => setProjecting(null)} />
      )}
    </section>
  );
}

function QuestionCard({ q, onProject }: { q: QuestionResult; onProject: () => void }) {
  return (
    <li className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4">
      <div className="flex items-start justify-between gap-4">
        <p className="min-w-0 break-words text-sm font-semibold">Câu {q.number}. {q.prompt}</p>
        <p className="flex-none text-right text-sm font-bold tabular-nums">
          {formatRate(q.correctRate)}
          <span className="text-caption block font-normal">đúng</span>
        </p>
      </div>
      <ul className="mt-3 space-y-2">
        {q.options.map((o) => {
          const share = q.answeredCount ? (o.count / q.answeredCount) * 100 : 0;
          return (
            <li key={o.letter} className="text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className={`min-w-0 break-words ${o.isCorrect ? "font-semibold" : ""}`}>
                  {o.letter}. {o.label}
                  {o.isCorrect && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap text-xs text-success-700 dark:text-emerald-300">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      đáp án đúng
                    </span>
                  )}
                </span>
                <span className="flex-none tabular-nums text-[rgb(var(--text-muted))]">{o.count} người</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]" aria-hidden="true">
                <div className={`h-full rounded-full ${o.isCorrect ? "bg-success-500" : "bg-gray-400"}`} style={{ width: `${share}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-caption">
          {q.answeredCount} người trả lời · {q.skippedCount} người không trả lời · trung bình {formatSeconds(q.avgResponseMs)}
        </p>
        <button
          type="button"
          onClick={onProject}
          aria-label={`Chiếu câu ${q.number}`}
          className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-[rgb(var(--brand))] hover:underline"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
          Chiếu câu này
        </button>
      </div>
    </li>
  );
}
