/** Hàng việc của máy sinh học liệu: món nào làm theo bài, món nào chờ món nào, giao việc gì tiếp. Hàm thuần. */
import { ITEMS } from "@/lib/courseItems";

export type JobStatus = "queued" | "running" | "done";
export type QueueJob = { id: string; item: string; target: string; status: string; notBefore: Date; createdAt: Date };

/** `target` của việc làm cho cả khoá, không thuộc bài nào. */
export const WHOLE_COURSE = "course";

/** Món đã có máy làm (producer.ts). Món khác tích được nhưng việc nằm chờ tới khi có máy. */
export const MACHINE_ITEMS = ["web", "exercises", "flashcards", "pictures", "audio"];

/** Tích sẵn cho khoá mới; admin bỏ tích được trước khi bấm làm. */
export const DEFAULT_ITEMS = ["web", "exercises", "pictures", "audio"];

/** Các món làm riêng cho từng bài; món còn lại làm một lần cho cả khoá. */
const PER_LESSON = new Set(["web", "exercises", "exam", "flashcards", "ipa", "origin", "audio", "pictures", "film", "song", "shorts"]);

/** Thứ tự riêng của hàng việc, thêm vào `needs` khai ở courseItems.ts: chưa có bài đọc thì chưa sinh gì cho bài. */
const FIRST: Record<string, string[]> = {
  exercises: ["web"],
  exam: ["web"],
  flashcards: ["web"],
  ipa: ["web"],
  origin: ["web"],
  audio: ["web"],
  pictures: ["web"],
  film: ["pictures", "audio"],
  song: ["web"],
};

export function needsOf(item: string): string[] {
  return [...new Set([...(FIRST[item] ?? []), ...(ITEMS.find((i) => i.key === item)?.needs ?? [])])];
}

/** `sample`: chỉ Bài 1, kèm món của cả khoá mà bài đó cần tới. */
export function planJobs(ticked: string[], lessonIds: string[], scope: "sample" | "all"): { item: string; target: string }[] {
  const wanted = ticked.filter((k) => ITEMS.some((i) => i.key === k));
  const lessons = scope === "sample" ? lessonIds.slice(0, 1) : lessonIds;
  const needed = new Set(wanted.filter((k) => PER_LESSON.has(k)).flatMap(needsOf));
  return wanted.flatMap((item) => {
    if (PER_LESSON.has(item)) return lessons.map((target) => ({ item, target }));
    return scope === "all" || needed.has(item) ? [{ item, target: WHOLE_COURSE }] : [];
  });
}

/** Những món phải xong trước mà còn dang dở, cho đúng bài này hoặc cho cả khoá. */
export function waitingOn(job: Pick<QueueJob, "item" | "target">, jobs: QueueJob[]): string[] {
  return needsOf(job.item).filter((need) =>
    jobs.some(
      (other) =>
        other.item === need &&
        other.status !== "done" &&
        (other.target === job.target || other.target === WHOLE_COURSE || job.target === WHOLE_COURSE),
    ),
  );
}

export function pickJob<J extends QueueJob>(jobs: J[], allowed: Set<string>, now: Date): J | null {
  const ready = jobs.filter(
    (j) => j.status === "queued" && allowed.has(j.item) && j.notBefore <= now && waitingOn(j, jobs).length === 0,
  );
  return ready.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null;
}

/** Lỗi thì làm lại, chờ lâu dần, tối đa một giờ giữa hai lần (thầy Lâm: «lỗi thì chạy lại … cho đến khi xong»). */
export const retryDelayMs = (attempts: number) => Math.min(Math.max(attempts, 1) * 5, 60) * 60_000;
