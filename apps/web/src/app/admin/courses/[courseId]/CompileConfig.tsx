import Link from "next/link";
import { Fragment } from "react";
import { GROUP_NOTES, ITEMS, itemColumns, waitingFor, type Have } from "@/lib/courseItems";
import { RunButton } from "../../tien-do-hoc-lieu/RunButton";
import { Tick } from "../../tien-do-hoc-lieu/Tick";
import type { CourseSummary } from "../../tien-do-hoc-lieu/loadMaterials";

const HAVE: Record<Have, { mark: string; word: string; tone: string }> = {
  yes: { mark: "✓", word: "Có", tone: "text-emerald-700 dark:text-emerald-300" },
  part: { mark: "◐", word: "Một phần", tone: "text-amber-800 dark:text-amber-300" },
  no: { mark: "✕", word: "Chưa có", tone: "text-red-700 dark:text-red-300" },
  unknown: { mark: "?", word: "Chưa đo được", tone: "text-muted" },
  na: { mark: "—", word: "Không áp dụng", tone: "text-muted" },
};

/**
 * Cấu hình biên soạn của khoá (thầy Lâm 12/12/2026: nằm trong trang chi tiết, thay cho bảng tích chung).
 * Cấu hình đi theo giáo trình, nên các khoá cùng giáo trình dùng chung.
 */
export function CompileConfig({ summary, running, ticked, percent }: { summary: CourseSummary; running: boolean; ticked: string[]; percent: number | null }) {
  const column = itemColumns({ profile: summary.profile, steps: summary.steps, lessons: summary.books.flatMap((b) => b.lessons) });
  const groups = [...new Set(ITEMS.map((i) => i.group))];
  return (
    <section className="card mb-4 space-y-3 p-4" aria-labelledby="bien-soan">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="bien-soan" className="font-semibold">
          Biên soạn
        </h2>
        <span className="text-sm tabular-nums">{percent == null ? "—" : `${percent}%`}</span>
        <span className="text-sm text-muted">{running ? "Máy đang làm" : "Tạm nghỉ"}</span>
        <RunButton course={summary.key} title={summary.title} running={running} />
        <Link href={`/admin/tien-do-hoc-lieu?khoa=${summary.key}`} prefetch={false} className="link ml-auto text-sm">
          Tiến độ cả giáo trình
        </Link>
      </div>
      <p className="text-xs text-muted">
        Áp dụng cho cả giáo trình {summary.title}. Tích «Làm» ở món muốn có; máy chỉ làm ô được tích và khi giáo trình đang chạy. Bấm là lưu luôn.
      </p>
      <ul className="divide-y divide-token text-sm">
        {groups.map((g) => (
          <Fragment key={g}>
            <li className="bg-[rgb(var(--surface-muted))] px-2 py-1.5 font-semibold">
              {g}
              {GROUP_NOTES[g] && <span className="ml-2 font-normal text-muted">{GROUP_NOTES[g]}</span>}
            </li>
            {ITEMS.filter((i) => i.group === g).map((item) => {
              const cell = column.get(item.key)!;
              const look = HAVE[cell.have];
              const on = ticked.includes(item.key);
              const machine = summary.profile.auto?.includes(item.key) ?? false;
              const waiting = waitingFor(item, column);
              const open = cell.have !== "yes" && cell.have !== "na";
              return (
                <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1.5">
                  <span className="min-w-40 flex-1 font-medium">{item.label}</span>
                  <span className={look.tone}>
                    <span aria-hidden>{look.mark} </span>
                    {look.word}
                    {cell.note && <span className="ml-2 tabular-nums text-muted">{cell.note}</span>}
                  </span>
                  <span className="flex w-52 flex-col items-end">
                    {open && <Tick course={summary.key} item={item.key} label={`Làm ${item.label} cho ${summary.title}`} checked={on} />}
                    {open && on && (
                      <span className="text-xs text-muted">
                        {!machine ? "Chưa có máy làm món này" : waiting.length ? `Đang chờ: ${waiting.join(", ")}` : !running ? "Đang tạm nghỉ, bấm Chạy" : "Máy được làm"}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </Fragment>
        ))}
      </ul>
    </section>
  );
}
