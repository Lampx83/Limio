/**
 * Máy soạn của «Tạo khoá trên web», chạy trong dịch vụ worker. Hai làn: chữ và giọng làm lần lượt; tranh làn riêng vì
 * phải chờ GPU. Chỉ nhận việc của giáo trình admin đang chọn, món đang tích (jobs.ts).
 */
import { getOpenaiClient } from "@/lib/openaiClient";
import { claimJob, failJob, finishJob, releaseJobs } from "./jobs";
import { MACHINES, type Tools } from "./machines";
import { vidgenPainter } from "./vidgen";

const WORKER = "limio-san-xuat";
const IDLE_MS = 30_000;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : String(e));

/** Nhận một việc và làm. Trả false khi không có việc. */
export async function runOnce(items: string[], tools: Tools): Promise<boolean> {
  const job = await claimJob(WORKER, items);
  if (!job) return false;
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
  return true;
}

export function startProducer(): void {
  // Tranh và giọng phải ghi vào kho tệp mà web đọc được; không có S3 thì tệp nằm lại trong máy này.
  const sharedStorage = !!process.env.S3_BUCKET;
  const painter = sharedStorage ? vidgenPainter() : null;
  const tools: Tools = { openai: getOpenaiClient, painter, sleep };
  const lanes = [["web", "exercises", ...(sharedStorage ? ["audio"] : [])], ...(painter ? [["pictures"]] : [])];
  void releaseJobs(WORKER)
    .catch((e) => console.error(`[san-xuat] không trả được việc dở: ${message(e)}`))
    .finally(() => {
      for (const items of lanes) {
        void (async () => {
          for (;;) {
            const worked = await runOnce(items, tools).catch((e) => {
              console.error(`[san-xuat] ${message(e)}`);
              return false;
            });
            if (!worked) await sleep(IDLE_MS);
          }
        })();
      }
    });
  console.log(`[san-xuat] bật: ${lanes.flat().join(", ")}`);
}
