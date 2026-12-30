"use client";

import { useState } from "react";
import { type ProgressPoint, chartSegments } from "@/lib/listeningProgressView";

const X = (i: number, n: number) => ((i + 0.5) / n) * 100;
const TICKS = [0, 25, 50, 75, 100];

/** Phần trăm ô form đúng ở lần kiểm tra đầu tiên, mỗi bài một điểm. Bài chưa có kết quả thì để trống, đường không nối qua. */
export default function ProgressChart({ points }: { points: ProgressPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const last = points.reduce((k, p, i) => (p.percent === null ? k : i), -1);
  const every = n <= 12 ? 1 : 4;
  const shown = active === null ? null : points[active]!;
  return (
    <figure className="mt-3 rounded-2xl border border-token bg-[rgb(var(--surface))] p-4 sm:p-5">
      <div className="overflow-x-auto">
        <div style={{ minWidth: n * 26 + 44 }}>
          <div className="flex">
            <div className="relative h-56 w-11 shrink-0 text-xs tabular-nums text-muted" aria-hidden>
              {TICKS.map((t) => <span key={t} className="absolute right-2 translate-y-1/2" style={{ bottom: `${8 + t * 0.84}%` }}>{t}%</span>)}
            </div>
            <div className="relative h-56 flex-1" onMouseLeave={() => setActive(null)}>
              {TICKS.map((t) => <div key={t} className="absolute inset-x-0 border-t border-token" style={{ bottom: `${8 + t * 0.84}%` }} />)}
              <svg className="absolute inset-0 h-full w-full text-brand-700 dark:text-brand-600" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                {chartSegments(points).map((seg) => (
                  <polyline key={seg[0]} points={seg.map((i) => `${X(i, n)},${92 - points[i]!.percent! * 0.84}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                ))}
              </svg>
              {active !== null && <div className="pointer-events-none absolute inset-y-0 border-l border-token" style={{ left: `${X(active, n)}%` }} />}
              {points.map((p, i) => p.percent !== null && (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Bài ${p.number}: ${p.percent}%, ${p.correct}/${p.total} ô${p.done ? "" : ", đang làm"}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                  className="absolute inset-y-0 -translate-x-1/2"
                  style={{ left: `${X(i, n)}%`, width: `${100 / n}%` }}
                >
                  <span
                    className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-[rgb(var(--surface))] ${p.done ? "bg-brand-700 dark:bg-brand-600" : "border-2 border-brand-700 bg-[rgb(var(--surface))] dark:border-brand-600"}`}
                    style={{ bottom: `${8 + p.percent * 0.84}%` }}
                  />
                  {i === last && <span className={`absolute text-sm font-medium tabular-nums ${i === n - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`} style={{ bottom: `${p.percent > 85 ? 8 + p.percent * 0.84 - 13 : 8 + p.percent * 0.84 + 4}%` }}>{p.percent}%</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="relative ml-11 h-5 text-xs tabular-nums text-muted" aria-hidden>
            {points.map((p, i) => i % every === 0 && <span key={p.id} className="absolute -translate-x-1/2" style={{ left: `${X(i, n)}%` }}>{p.number}</span>)}
          </div>
          <p className="ml-11 text-center text-xs text-muted">Bài</p>
        </div>
      </div>
      <p className="mt-3 min-h-[3rem] text-body sm:min-h-[1.5rem]" aria-live="polite">
        {shown ? <><strong className="tabular-nums">{shown.percent}%</strong> ({shown.correct}/{shown.total} ô), {shown.title}{shown.done ? "" : ", đang làm"}</> : <span className="text-muted">Đưa chuột hoặc chạm vào một điểm để xem chi tiết.</span>}
      </p>
      <figcaption className="mt-1 text-sm text-muted">Điểm rỗng là bài đang làm dở. Các bài khó dễ khác nhau, nên hãy nhìn xu hướng qua nhiều bài thay vì so từng cặp bài.</figcaption>
    </figure>
  );
}
