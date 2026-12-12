import type { Status, StepView } from "@/lib/courseMaterials";
import { timeAgo } from "./Pipeline";
import type { CourseSummary } from "./loadMaterials";
import { RunButton } from "./RunButton";

const TONE: Record<Status, { card: string; pill: string }> = {
  done: { card: "border-emerald-500", pill: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" },
  run: { card: "border-sky-500 bg-sky-50 dark:bg-sky-950/40", pill: "bg-sky-600 text-white" },
  error: { card: "border-red-500 bg-red-50 dark:bg-red-950/40", pill: "bg-red-600 text-white" },
  wait: { card: "border-amber-400", pill: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  paused: { card: "border-orange-400", pill: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200" },
  auto: { card: "border-sky-300", pill: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200" },
  idle: { card: "border-slate-400", pill: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200" },
  none: { card: "border-dashed border-red-300", pill: "bg-[rgb(var(--surface-muted))] text-red-700 dark:text-red-300" },
  unknown: { card: "border-dashed border-token", pill: "bg-[rgb(var(--surface-muted))] text-muted" },
};

const amount = (s: StepView) => (s.done == null || !s.total ? null : `${s.done}/${s.total}${s.unit ? ` ${s.unit}` : ""}`);

function Card({ s }: { s: StepView }) {
  const pct = s.done != null && s.total ? Math.min(100, Math.round((100 * s.done) / s.total)) : null;
  return (
    <div className={`rounded-lg border border-l-4 p-3 ${TONE[s.status].card}`} title={s.note}>
      <div className="flex flex-wrap items-start justify-between gap-1">
        <h3 className="text-sm font-semibold">{s.label}</h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[s.status].pill}`}>{s.statusLabel}</span>
      </div>
      {pct != null && (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs tabular-nums">
            {amount(s)} · {pct}%{s.scale != null && s.scale < 1 && <span className="text-muted"> (mới tính Book đã có trên web)</span>}
          </p>
        </>
      )}
      {s.items.length > 0 && (
        <ul className="mt-1 text-xs">
          {s.items.slice(0, 3).map((i) => (
            <li key={i}>Món: {i}</li>
          ))}
          {s.items.length > 3 && <li className="text-muted">và {s.items.length - 3} món nữa</li>}
        </ul>
      )}
      {s.why && <p className="mt-1 text-caption">{s.why}</p>}
      {s.needsLabels.length > 0 && (
        <p className="mt-1 text-caption">
          Cần:{" "}
          {s.needsLabels.map((n, i) => (
            <span key={n.label}>
              {i > 0 && ", "}
              <span className={n.ready ? "text-emerald-700 dark:text-emerald-300" : "text-amber-800 dark:text-amber-300"}>
                {n.ready ? "✓ " : ""}
                {n.label}
              </span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function NowList({ title, steps }: { title: string; steps: StepView[] }) {
  if (!steps.length) return null;
  return (
    <div>
      <p className="font-semibold">{title}</p>
      <ul className="mt-1 space-y-1">
        {steps.map((s) => (
          <li key={s.key}>
            <span className={`mr-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${TONE[s.status].pill}`}>{s.statusLabel}</span>
            <span className="font-medium">{s.label}</span>
            {amount(s) && <span className="text-muted"> · {amount(s)}</span>}
            {(s.items.length > 0 || s.why) && <div className="text-caption">{s.items.length ? s.items.slice(0, 4).join("; ") : s.why}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Quy trình sinh học liệu của một giáo trình: đang làm gì, rồi từng bước theo thứ tự phụ thuộc. */
export function ProcessFlow({ course, paused }: { course: CourseSummary; paused?: boolean }) {
  const steps = course.steps;
  const running = steps.filter((s) => s.status === "run");
  const stages = [...new Set(steps.map((s) => s.stage))].sort((a, b) => a - b);
  return (
    <section className="space-y-3" aria-labelledby="quy-trinh">
      <div>
        <h2 id="quy-trinh" className="text-h2">
          Quy trình sinh học liệu
        </h2>
        <p className="text-caption">Đọc từ trên xuống. Các bước cùng một hàng làm song song được; dòng «Cần» ghi bước phải xong trước.</p>
      </div>

      <div className="space-y-3 rounded-lg border border-token p-3 text-sm" aria-label="Lúc này">
        {paused && (
          <div className="banner-info flex flex-wrap items-center justify-between gap-2">
            <p>
              <b>Tạm nghỉ:</b> máy không nhận việc mới của giáo trình này (việc đang dở vẫn được làm nốt). Bấm «Chạy» để máy làm tiếp; các giáo trình khác không bị ảnh hưởng.
            </p>
            <RunButton course={course.key} title={course.title} />
          </div>
        )}
        {!course.machineAt ? (
          <p>
            <b>Chưa chạy tự động:</b> chưa máy nào của giáo trình này báo đang làm bước nào. Sơ đồ dưới chỉ cho biết đã có đến đâu.
          </p>
        ) : course.machineStale ? (
          <p className="banner-warning">Máy báo lần cuối {timeAgo(course.machineAt)}, quá lâu nên không biết đang làm gì.</p>
        ) : (
          <>
            {running.length === 0 && <p className="font-semibold">Lúc này không có bước nào đang chạy.</p>}
            <NowList title="Đang làm" steps={running} />
            <NowList title="Lỗi" steps={steps.filter((s) => s.status === "error")} />
            <NowList title="Đang chờ hoặc tạm dừng" steps={steps.filter((s) => s.status === "wait" || s.status === "paused")} />
            <p className="text-caption">Máy báo {timeAgo(course.machineAt)}.</p>
          </>
        )}
      </div>

      <ol className="space-y-1">
        {stages.map((n, i) => (
          <li key={n}>
            {i > 0 && (
              <div aria-hidden className="pb-1 text-center text-muted">
                ↓
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {steps
                .filter((s) => s.stage === n)
                .map((s) => (
                  <Card key={s.key} s={s} />
                ))}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
