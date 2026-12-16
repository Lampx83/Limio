import type { Status, StepView } from "@/lib/courseMaterials";
import { timeAgo } from "./Pipeline";
import type { CourseSummary } from "./loadMaterials";
import { RunButton } from "./RunButton";
import { StepPeek } from "./StepPeek";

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

/** Các bước trang «từng mục» có ô xem (xem.html, `PEEK`); tiếng đọc xem chung với tranh. */
const PEEKABLE = new Set([
  "idioms", "script", "portraits", "live", "frames", "clips", "assemble", "publish", "web", "pictures", "ipa", "song", "shorts", "cards", "ar", "models3d", "flipbook",
]);

/** Bấm vào thẻ một bước thì xem được gì: ô xem trong trang (`src`), một trang khác (`href`), hay không có gì. */
export function peekOf(profile: { flow?: string; landing?: string }, key: string): { src: string } | { href: string } | null {
  if (key === "landing") return profile.landing ? { href: profile.landing } : null;
  const panel = key === "audio" ? "pictures" : key;
  return profile.flow && PEEKABLE.has(panel) ? { src: `/read/${profile.flow}/index.html#peek=${panel}` } : null;
}

function Card({ s, peek }: { s: StepView; peek: ReturnType<typeof peekOf> }) {
  const pct = s.done != null && s.total ? Math.min(100, Math.round((100 * s.done) / s.total)) : null;
  const className = `rounded-lg border border-l-4 p-2.5 ${TONE[s.status].card}`;
  const body = (
    <>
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
    </>
  );
  if (peek && "src" in peek) {
    return (
      <StepPeek src={peek.src} title={s.label} className={className}>
        {body}
      </StepPeek>
    );
  }
  return (
    <div className={className} title={s.note}>
      {body}
      {peek && (
        <a href={peek.href} target="_blank" rel="noopener" className="link mt-1 inline-block text-xs">
          Xem nội dung
        </a>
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
        <p className="text-caption">
          Đọc từ trái sang phải. Các bước cùng một cột làm song song được; dòng «Cần» ghi bước phải xong trước.
          {course.profile.flow && " Bấm vào một bước để xem nội dung đã làm."}
        </p>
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

      <ol className="flex items-start gap-1 overflow-x-auto p-1 pb-3">
        {stages.map((n, i) => (
          <li key={n} className="flex min-w-[10rem] flex-1 basis-0 gap-1">
            {i > 0 && (
              <div aria-hidden className="pt-8 text-muted">
                →
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-caption">Bước {i + 1}</p>
              {steps
                .filter((s) => s.stage === n)
                .map((s) => (
                  <Card key={s.key} s={s} peek={peekOf(course.profile, s.key)} />
                ))}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
