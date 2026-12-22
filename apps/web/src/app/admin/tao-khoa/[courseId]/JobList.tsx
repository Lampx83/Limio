import DateTime from "@/components/ui/DateTime";
import { ITEMS } from "@/lib/courseItems";
import { MACHINE_ITEMS, waitingOn, type QueueJob } from "@/lib/courseFactory/queue";
import { retryJobAction } from "../actions";

type Job = QueueJob & { attempts: number; error: string | null };

const label = (item: string) => ITEMS.find((i) => i.key === item)?.label ?? item;

/** Hàng việc của khoá: món nào, bài nào, đang ở đâu, lỗi gì. */
export function JobList({
  courseId,
  jobs,
  lessonNames,
  machinesOn,
  now,
}: {
  courseId: string;
  jobs: Job[];
  lessonNames: Map<string, string>;
  /** món máy soạn đang bật; null = chưa biết */
  machinesOn: string[] | null;
  now: Date;
}) {
  return (
    <ul className="card divide-y divide-slate-200 dark:divide-slate-700">
      {jobs.map((job) => {
        const waiting = waitingOn(job, jobs);
        const later = job.status === "queued" && job.notBefore > now;
        return (
          <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b>{label(job.item)}</b>
              <span className="text-muted"> · {lessonNames.get(job.target) ?? "cả khoá"}</span>
              {job.error && job.status !== "done" && (
                <span className="block text-sm text-red-700 dark:text-red-300">
                  Lỗi lần trước: {job.error}
                  {later && (
                    <>
                      {" "}Máy tự làm lại lúc <DateTime value={job.notBefore} format="time" />.
                    </>
                  )}
                </span>
              )}
            </span>
            <span className="flex items-center gap-2 text-sm">
              {job.status === "done"
                ? "Xong"
                : job.status === "running"
                  ? "Đang làm"
                  : !MACHINE_ITEMS.includes(job.item)
                    ? "Chưa có máy làm món này"
                    : machinesOn && !machinesOn.includes(job.item)
                      ? "Máy làm món này đang tắt, cần kiểm máy chủ"
                      : waiting.length
                        ? `Chờ: ${waiting.map(label).join(", ")}`
                        : "Chờ máy"}
              {later && (
                <form action={retryJobAction.bind(null, courseId, job.id)}>
                  <button type="submit" className="btn btn-secondary btn-sm">Chạy lại ngay</button>
                </form>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
