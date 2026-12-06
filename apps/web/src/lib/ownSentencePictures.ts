/**
 * Một lượt vẽ hình cho «câu của tôi»: gửi cảnh mới tới máy vẽ, nhặt hình đã xong, đưa lên kho riêng. Máy vẽ dùng chung
 * GPU nên việc có thể chờ nhiều giờ: mã việc được nhớ trong `pending` (khoá = câu + băm đầu vào) giữa các lượt.
 */

export interface DrawJob {
  id: string;
  userId: string;
  courseId: string;
  contentItemId: string;
  itemId: string;
  scene: string;
  inputHash: string;
}

export interface DrawDeps {
  list(limit: number): Promise<DrawJob[]>;
  attach(job: DrawJob, pictureKey: string): Promise<boolean>;
  fail(job: DrawJob): Promise<void>;
  vidgen: {
    submit(scene: string): Promise<string>;
    /** Trạng thái các việc còn trên máy vẽ. */
    states(ids: string[]): Promise<Map<string, string>>;
    file(id: string): Promise<Buffer>;
    remove(id: string): Promise<void>;
  };
  toWebp(image: Buffer): Promise<Buffer>;
  store(key: string, body: Buffer): Promise<void>;
}

const DONE = new Set(["done", "ready", "succeeded", "completed"]);
const BUSY = new Set(["queued", "running", "processing", "pending"]);

export async function drawRound(deps: DrawDeps, pending: Record<string, string>, opts: { maxPending?: number; limit?: number } = {}) {
  const maxPending = opts.maxPending ?? 4;
  const jobs = await deps.list(opts.limit ?? 50);
  const byKey = new Map(jobs.map((j) => [`${j.id}:${j.inputHash}`, j]));
  let drawn = 0;
  for (const key of Object.keys(pending)) if (!byKey.has(key)) delete pending[key];

  const waiting = Object.entries(pending);
  if (waiting.length > 0) {
    const states = await deps.vidgen.states(waiting.map(([, id]) => id));
    for (const [key, id] of waiting) {
      const state = states.get(id);
      if (state && BUSY.has(state)) continue;
      const job = byKey.get(key)!;
      if (state && DONE.has(state)) {
        const pictureKey = `own-sentences/${job.userId}/${job.id}-${job.inputHash.slice(0, 8)}.webp`;
        await deps.store(pictureKey, await deps.toWebp(await deps.vidgen.file(id)));
        if (await deps.attach(job, pictureKey)) drawn++;
        await deps.vidgen.remove(id);
      } else await deps.fail(job);
      delete pending[key];
      byKey.delete(key);
    }
  }

  let sent = 0;
  for (const [key, job] of byKey) {
    if (Object.keys(pending).length >= maxPending) break;
    if (pending[key]) continue;
    try {
      pending[key] = await deps.vidgen.submit(job.scene);
      sent++;
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 400 || status === 422) await deps.fail(job);
      else console.warn("[own-sentences] chưa gửi được:", (e as Error).message);
    }
  }
  return { drawn, sent, waiting: Object.keys(pending).length };
}
