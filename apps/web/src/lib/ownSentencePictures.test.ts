import { describe, expect, it, vi } from "vitest";
import { drawRound, type DrawDeps, type DrawJob } from "./ownSentencePictures";

const job = (n: number): DrawJob => ({ id: `s${n}`, userId: "u1", courseId: "c1", contentItemId: "b1", itemId: `i${n}`, scene: `scene ${n}`, inputHash: `${n}abcdef0123456789` });

function fx(jobs: DrawJob[], states: Record<string, string> = {}) {
  let sent = 0;
  const deps = {
    list: vi.fn(async () => jobs),
    attach: vi.fn(async () => true),
    fail: vi.fn(async () => {}),
    vidgen: {
      submit: vi.fn(async (_scene: string) => `v${++sent}`),
      states: vi.fn(async () => new Map(Object.entries(states))),
      file: vi.fn(async () => Buffer.from("png")),
      remove: vi.fn(async () => {}),
    },
    toWebp: vi.fn(async (b: Buffer) => b),
    store: vi.fn(async () => {}),
  } satisfies DrawDeps;
  return deps;
}

describe("vẽ hình cho «câu của tôi»", () => {
  it("câu mới: gửi đúng một lần, nhớ mã việc", async () => {
    const deps = fx([job(1)], { v1: "queued" });
    const pending: Record<string, string> = {};
    await drawRound(deps, pending);
    await drawRound(deps, pending);
    expect(deps.vidgen.submit).toHaveBeenCalledTimes(1);
    expect(pending).toEqual({ "s1:1abcdef0123456789": "v1" });
    expect(deps.attach).not.toHaveBeenCalled();
  });

  it("xong thì đưa hình lên kho riêng, gắn vào câu, dọn việc ở máy vẽ", async () => {
    const deps = fx([job(1)], { v7: "done" });
    const pending = { "s1:1abcdef0123456789": "v7" };
    const r = await drawRound(deps, pending);
    expect(deps.store).toHaveBeenCalledWith("own-sentences/u1/s1-1abcdef0.webp", expect.any(Buffer));
    expect(deps.attach).toHaveBeenCalledWith(job(1), "own-sentences/u1/s1-1abcdef0.webp");
    expect(deps.vidgen.remove).toHaveBeenCalledWith("v7");
    expect(pending).toEqual({});
    expect(r.drawn).toBe(1);
  });

  it("máy vẽ báo hỏng hoặc làm mất việc: tính một lần hỏng và để lượt sau gửi lại", async () => {
    for (const states of [{ v7: "failed" }, {}]) {
      const deps = fx([job(1)], states as Record<string, string>);
      const pending = { "s1:1abcdef0123456789": "v7" };
      await drawRound(deps, pending);
      expect(deps.fail).toHaveBeenCalledWith(job(1));
      expect(pending).toEqual({});
    }
  });

  it("đề bị từ chối (400/422) tính là hỏng; lỗi tạm thời thì không, và không chặn câu khác", async () => {
    const deps = fx([job(1), job(2), job(3)]);
    deps.vidgen.submit
      .mockRejectedValueOnce(Object.assign(new Error("rejected"), { status: 422 }))
      .mockRejectedValueOnce(Object.assign(new Error("busy"), { status: 503 }))
      .mockResolvedValueOnce("v9");
    const pending: Record<string, string> = {};
    await drawRound(deps, pending);
    expect(deps.fail).toHaveBeenCalledTimes(1);
    expect(deps.fail).toHaveBeenCalledWith(job(1));
    expect(pending).toEqual({ "s3:3abcdef0123456789": "v9" });
  });

  it("việc nhớ của câu đã đổi hoặc đã xoá thì bỏ khỏi sổ", async () => {
    const deps = fx([]);
    const pending = { "s1:cu": "v1" };
    await drawRound(deps, pending);
    expect(pending).toEqual({});
  });

  it("mỗi lượt chỉ giữ tối đa vài việc đang chờ ở máy vẽ", async () => {
    const jobs = [1, 2, 3, 4, 5, 6].map(job);
    const deps = fx(jobs, { v1: "queued", v2: "queued", v3: "queued" });
    const pending: Record<string, string> = {};
    await drawRound(deps, pending, { maxPending: 3 });
    await drawRound(deps, pending, { maxPending: 3 });
    expect(deps.vidgen.submit).toHaveBeenCalledTimes(3);
  });
});
