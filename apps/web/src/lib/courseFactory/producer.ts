/**
 * Máy soạn của «Tạo khoá trên web», chạy trong dịch vụ worker. Chữ, giọng, tranh mỗi thứ một làn để món chờ GPU không giữ
 * chân món khác. Chỉ nhận việc của giáo trình admin đang chọn, món đang tích (jobs.ts).
 */
import { getOpenaiClient } from "@/lib/openaiClient";
import { claimJob, failJob, finishJob, releaseJobs, saveMachinesOn } from "./jobs";
import { MACHINES, type Job, type Tools } from "./machines";
import { vidgenPainter } from "./vidgen";

const WORKER = "limio-san-xuat";
const IDLE_MS = 30_000;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : String(e));

async function runJob(job: Job, tools: Tools): Promise<void> {
  const label = `${job.course.slug} · ${job.item} · ${job.lesson?.title ?? "cả khoá"}`;
  console.log(`[san-xuat] làm ${label}`);
  try {
    await MACHINES[job.item]!(job, tools);
    await finishJob(job.id, WORKER);
    console.log(`[san-xuat] xong ${label}`);
  } catch (e) {
    console.error(`[san-xuat] lỗi ${label}: ${message(e)}`);
    await failJob(job.id, WORKER, message(e));
  }
}

export type Lane = { items: string[]; /** số việc làm cùng lúc */ limit: number };

/**
 * Chữ và tranh làm nhiều việc cùng lúc: LLM trên 232 nhận 16 yêu cầu song song, còn Vidgen chỉ chia tranh cho các máy GPU
 * khi trong hàng có sẵn nhiều tranh. Giới hạn để không lấn việc của người học và của giáo trình khác.
 */
export function lanesFor({ storage, painter }: { storage: boolean; painter: boolean }): Lane[] {
  return [
    { items: ["web", "exercises", "flashcards"], limit: 4 },
    // Tranh và giọng phải ghi vào kho tệp mà web đọc được; không có S3 thì tệp nằm lại trong máy này.
    ...(storage ? [{ items: ["audio"], limit: 1 }] : []),
    ...(storage && painter ? [{ items: ["pictures"], limit: 6 }] : []),
  ];
}

/** Giữ tối đa `limit` việc chạy cùng lúc. Việc nào xong là nhận việc kế ngay; hết việc thì lát nữa hỏi lại. */
export async function runLane(lane: Lane, tools: Tools, keepGoing: () => boolean = () => true): Promise<void> {
  const running = new Set<Promise<void>>();
  while (keepGoing()) {
    const job = await claimJob(WORKER, lane.items).catch((e) => {
      console.error(`[san-xuat] ${message(e)}`);
      return null;
    });
    if (job) {
      const work: Promise<void> = runJob(job, tools)
        .catch((e) => console.error(`[san-xuat] ${message(e)}`))
        .finally(() => running.delete(work));
      running.add(work);
    }
    if (running.size >= lane.limit) await Promise.race(running);
    else if (!job) await Promise.race([tools.sleep(IDLE_MS), ...running]);
  }
  await Promise.all(running);
}

export function startProducer(): void {
  const storage = !!process.env.S3_BUCKET;
  const painter = storage ? vidgenPainter() : null;
  const tools: Tools = { openai: (userId) => getOpenaiClient({ feature: "course_factory.produce", userId }), painter, sleep };
  const lanes = lanesFor({ storage, painter: !!painter });
  const on = lanes.flatMap((l) => l.items);
  if (storage && !painter) console.error("[san-xuat] TẮT máy vẽ: không đọc được tệp khoá ở VIDGEN_KEY_FILE");
  void Promise.all([releaseJobs(WORKER), saveMachinesOn(on)])
    .catch((e) => console.error(`[san-xuat] khởi động chưa trọn: ${message(e)}`))
    .finally(() => lanes.forEach((lane) => void runLane(lane, tools)));
  console.log(`[san-xuat] bật: ${on.join(", ")}`);
}
