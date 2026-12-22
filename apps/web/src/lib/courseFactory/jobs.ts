/** Hàng việc trong database: xếp việc, giao cho máy, nhận kết quả. Luật giao việc ở queue.ts. */
import { prisma } from "@feedbackme/db";
import { getActiveCourses, getTicked } from "@/lib/activeCourse";
import { pickJob, planJobs, retryDelayMs, WHOLE_COURSE } from "./queue";

/** Máy nhận việc rồi im quá lâu (bị tắt giữa chừng) thì giao lại. Dựng một phim mất vài giờ. */
const STALE_MS = 6 * 60 * 60_000;

/** Trả số việc mới xếp; việc đã có thì không xếp lại. */
export async function enqueue(courseId: string, scope: "sample" | "all"): Promise<number> {
  const course = await prisma.course.findUniqueOrThrow({
    where: { id: courseId },
    select: {
      slug: true,
      modules: { orderBy: { orderIndex: "asc" }, select: { lessons: { orderBy: { orderIndex: "asc" }, select: { id: true } } } },
    },
  });
  const lessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const now = Date.now();
  const { count } = await prisma.productionJob.createMany({
    // createdAt lệch nhau 1 ms để máy làm đúng thứ tự bài
    data: planJobs(await getTicked(course.slug), lessonIds, scope).map((job, i) => ({ courseId, ...job, createdAt: new Date(now + i) })),
    skipDuplicates: true,
  });
  return count;
}

export const listJobs = (courseId: string) => prisma.productionJob.findMany({ where: { courseId }, orderBy: { createdAt: "asc" } });

/**
 * Giao một việc trong số các giáo trình đang chạy (có thể nhiều giáo trình cùng lúc), trong các món máy này làm được và admin đang tích.
 * Giáo trình nào bấm Chạy trước được xét trước; hết việc thì xét giáo trình kế, nên giáo trình không có việc không chặn giáo trình khác.
 */
export async function claimJob(worker: string, items: string[]) {
  for (const slug of await getActiveCourses()) {
    const job = await claimJobOf(slug, worker, items);
    if (job) return job;
  }
  return null;
}

async function claimJobOf(slug: string, worker: string, items: string[]) {
  const course = await prisma.course.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, production: { select: { brief: true } } },
  });
  if (!course) return null;
  const ticked = await getTicked(slug);
  const allowed = new Set(items.filter((i) => ticked.includes(i)));
  if (!allowed.size) return null;
  const now = new Date();
  await prisma.productionJob.updateMany({
    where: { courseId: course.id, status: "running", claimedAt: { lt: new Date(now.getTime() - STALE_MS) } },
    data: { status: "queued", worker: null, error: "Máy nhận việc rồi không báo lại" },
  });
  // Hai máy có thể cùng nhắm một việc: ai đổi được trạng thái trước thì được, người kia chọn việc khác.
  for (let i = 0; i < 5; i++) {
    const open = await prisma.productionJob.findMany({ where: { courseId: course.id, status: { in: ["queued", "running"] } } });
    const job = pickJob(open, allowed, now);
    if (!job) return null;
    const { count } = await prisma.productionJob.updateMany({
      where: { id: job.id, status: "queued" },
      data: { status: "running", worker, claimedAt: now, attempts: { increment: 1 } },
    });
    if (!count) continue;
    const lesson =
      job.target === WHOLE_COURSE
        ? null
        : await prisma.lesson.findUnique({ where: { id: job.target }, select: { id: true, title: true } });
    const { note } = await prisma.productionJob.findUniqueOrThrow({ where: { id: job.id }, select: { note: true } });
    return {
      id: job.id,
      item: job.item,
      note,
      course: { id: course.id, slug: course.slug, title: course.title, brief: course.production?.brief ?? "" },
      lesson,
    };
  }
  return null;
}

export async function finishJob(id: string, worker: string): Promise<boolean> {
  const { count } = await prisma.productionJob.updateMany({
    where: { id, worker, status: "running" },
    data: { status: "done", error: null, note: null },
  });
  return count > 0;
}

export async function failJob(id: string, worker: string, error: string): Promise<boolean> {
  const job = await prisma.productionJob.findUnique({ where: { id }, select: { attempts: true } });
  if (!job) return false;
  const { count } = await prisma.productionJob.updateMany({
    where: { id, worker, status: "running" },
    data: { status: "queued", worker: null, error: error.slice(0, 1000), notBefore: new Date(Date.now() + retryDelayMs(job.attempts)) },
  });
  return count > 0;
}

export async function retryNow(courseId: string, id: string): Promise<void> {
  await prisma.productionJob.updateMany({ where: { id, courseId, status: "queued" }, data: { notBefore: new Date() } });
}

/** Máy vừa khởi động: việc nó đang cầm là việc bỏ dở, trả lại hàng ngay thay vì đợi quá hạn. */
export async function releaseJobs(worker: string): Promise<number> {
  const { count } = await prisma.productionJob.updateMany({
    where: { worker, status: "running" },
    data: { status: "queued", worker: null },
  });
  return count;
}

/** Các món máy soạn đang bật (thiếu khoá máy vẽ hay kho tệp thì có món không bật), để trang nói đúng vì sao việc còn chờ. */
const MACHINES_ON_KEY = "content-workers:items-on";

export async function saveMachinesOn(items: string[]): Promise<void> {
  const value = JSON.stringify(items);
  await prisma.siteSetting.upsert({ where: { key: MACHINES_ON_KEY }, update: { value }, create: { key: MACHINES_ON_KEY, value } });
}

/** null = máy soạn chưa báo lần nào. */
export async function getMachinesOn(): Promise<string[] | null> {
  const row = await prisma.siteSetting.findUnique({ where: { key: MACHINES_ON_KEY } });
  return row ? (JSON.parse(row.value) as string[]) : null;
}

/** Máy vẽ nhớ mã tranh đang chờ ở đây, để khởi động lại không gửi vẽ lần nữa. */
export const pendingPictureKey = (jobId: string) => `production:picture:${jobId}`;

/** Làm từ chữ của bài đọc, nên bài đọc đổi thì phải làm lại theo. */
const FOLLOWS_READING = ["exercises", "flashcards", "audio"];

/** Admin xem rồi góp ý: làm lại món này theo góp ý. Việc đang chạy thì để nó xong đã. */
export async function redoJob(courseId: string, id: string, note: string): Promise<boolean> {
  const job = await prisma.productionJob.findFirst({ where: { id, courseId, status: { in: ["queued", "done"] } } });
  if (!job) return false;
  const again = { status: "queued", worker: null, error: null, attempts: 0, notBefore: new Date() };
  // `note` khác rỗng là dấu hiệu «đã có rồi vẫn làm lại»
  await prisma.productionJob.update({ where: { id }, data: { ...again, note: note.trim().slice(0, 2000) || "Làm lại, khác bản trước" } });
  await prisma.siteSetting.deleteMany({ where: { key: pendingPictureKey(id) } });
  if (job.item === "web") {
    await prisma.productionJob.updateMany({
      where: { courseId, target: job.target, item: { in: FOLLOWS_READING }, status: { in: ["queued", "done"] } },
      data: { ...again, note: "Bài đọc vừa đổi" },
    });
  }
  return true;
}
