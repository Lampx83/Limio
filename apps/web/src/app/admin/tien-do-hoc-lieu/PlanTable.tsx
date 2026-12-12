import { Fragment } from "react";
import { GROUP_NOTES, ITEMS, itemColumns, waitingFor, type Have } from "@/lib/courseItems";
import { RunButton } from "./RunButton";
import { Tick } from "./Tick";
import type { CourseSummary } from "./loadMaterials";

const HAVE: Record<Have, { mark: string; word: string; tone: string }> = {
  yes: { mark: "✓", word: "Có", tone: "text-emerald-700 dark:text-emerald-300" },
  part: { mark: "◐", word: "Một phần", tone: "text-amber-800 dark:text-amber-300" },
  no: { mark: "✕", word: "Chưa có", tone: "text-red-700 dark:text-red-300" },
  unknown: { mark: "?", word: "Chưa đo được", tone: "text-muted" },
  na: { mark: "—", word: "Không áp dụng", tone: "text-muted" },
};

/** Bảng món × giáo trình. Ô nào được tích, ở giáo trình đang được chọn, thì máy mới làm. */
export function PlanTable({ courses, active, ticked }: { courses: CourseSummary[]; active: string[]; ticked: Map<string, string[]> }) {
  const ordered = [...courses].sort((a, b) => Number(active.includes(b.key)) - Number(active.includes(a.key)));
  const columns = new Map(ordered.map((c) => [c.key, itemColumns({ profile: c.profile, steps: c.steps, lessons: c.books.flatMap((b) => b.lessons) })]));
  const groups = [...new Set(ITEMS.map((i) => i.group))];
  return (
    <section className="space-y-2" aria-labelledby="chon-viec">
      <h2 id="chon-viec" className="text-h2">
        Chọn việc cho máy
      </h2>
      <p className="text-caption">
        Tích «Làm» ở món muốn có. Máy chỉ làm ô được tích, và chỉ của giáo trình đang chạy (chạy được nhiều giáo trình cùng lúc). Bấm là lưu luôn.
      </p>
      <div className="overflow-x-auto rounded-lg border border-token">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="text-left">
              <th scope="col" className="sticky left-0 bg-[rgb(var(--surface))] p-2">
                Món
              </th>
              {ordered.map((c) => (
                <th key={c.key} scope="col" className="p-2">
                  <a href={`?khoa=${c.key}`} className="link">
                    {c.title}
                  </a>
                  <div className="text-caption font-normal">{active.includes(c.key) ? "Máy đang làm" : "Tạm nghỉ"}</div>
                  <RunButton course={c.key} title={c.title} running={active.includes(c.key)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g}>
                <tr className="border-t border-token bg-[rgb(var(--surface-muted))]">
                  <th colSpan={ordered.length + 1} scope="colgroup" className="p-2 text-left font-semibold">
                    {g}
                    {GROUP_NOTES[g] && <span className="ml-2 font-normal text-muted">{GROUP_NOTES[g]}</span>}
                  </th>
                </tr>
                {ITEMS.filter((i) => i.group === g).map((item) => (
                  <tr key={item.key} className="border-t border-token align-top">
                    <th scope="row" className="sticky left-0 bg-[rgb(var(--surface))] p-2 text-left font-medium">
                      {item.label}
                      {item.resource && <span className="ml-1 rounded bg-[rgb(var(--surface-muted))] px-1 text-xs font-normal text-muted" title={item.resource === "gpu" ? "Qua hàng đợi Vidgen, chia GPU 232 với các giáo trình khác" : "Chạy bằng CPU, không phải nhường GPU"}>{item.resource === "gpu" ? "GPU" : "CPU"}</span>}
                    </th>
                    {ordered.map((c) => {
                      const column = columns.get(c.key)!;
                      const cell = column.get(item.key)!;
                      const look = HAVE[cell.have];
                      const on = ticked.get(c.key)?.includes(item.key) ?? false;
                      const machine = c.profile.auto?.includes(item.key) ?? false;
                      const waiting = waitingFor(item, column);
                      const open = cell.have !== "yes" && cell.have !== "na";
                      return (
                        <td key={c.key} className={`p-2 ${active.includes(c.key) ? "bg-emerald-50/60 dark:bg-emerald-950/20" : ""}`}>
                          <div className={look.tone}>
                            <span aria-hidden>{look.mark} </span>
                            {look.word}
                          </div>
                          {cell.note && <div className="text-caption tabular-nums">{cell.note}</div>}
                          {open && <Tick course={c.key} item={item.key} label={`Làm ${item.label} cho ${c.title}`} checked={on} />}
                          {open && on && (
                            <div className="mt-1 text-caption">
                              {!machine ? "Chưa có máy làm món này" : waiting.length ? `Đang chờ: ${waiting.join(", ")}` : !active.includes(c.key) ? "Giáo trình đang tạm nghỉ, bấm Chạy" : "Máy được làm"}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
