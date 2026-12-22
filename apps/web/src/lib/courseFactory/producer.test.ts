import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ claim: vi.fn(), finish: vi.fn(), fail: vi.fn(), make: vi.fn() }));
vi.mock("./jobs", () => ({ claimJob: h.claim, finishJob: h.finish, failJob: h.fail, releaseJobs: vi.fn(), saveMachinesOn: vi.fn() }));
vi.mock("./machines", () => ({ MACHINES: { web: h.make } }));
vi.mock("@/lib/openaiClient", () => ({ getOpenaiClient: vi.fn() }));

import { lanesFor, runLane } from "./producer";
import type { Tools } from "./machines";

const tools = { sleep: (ms: number) => new Promise((r) => setTimeout(r, Math.min(ms, 5))) } as Tools;
const job = (id: number) => ({ id: `j${id}`, item: "web", course: { slug: "k" }, lesson: { id: `l${id}`, title: `Bài ${id}` } });

describe("runLane", () => {
  beforeEach(() => Object.values(h).forEach((f) => f.mockReset()));

  it("làm nhiều việc cùng lúc nhưng không quá giới hạn, và làm hết hàng", async () => {
    let next = 0;
    let now = 0;
    let most = 0;
    h.claim.mockImplementation(async () => (next < 10 ? job(next++) : null));
    h.make.mockImplementation(async () => {
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, 5));
      now--;
    });
    await runLane({ items: ["web"], limit: 4 }, tools, () => h.finish.mock.calls.length < 10);
    expect(most).toBe(4);
    expect(h.finish).toHaveBeenCalledTimes(10);
  });

  it("một việc lỗi thì ghi lỗi cho việc đó, việc khác vẫn chạy", async () => {
    const queue = [job(1), job(2)];
    h.claim.mockImplementation(async () => queue.shift() ?? null);
    h.make.mockRejectedValueOnce(new Error("LLM bận"));
    await runLane({ items: ["web"], limit: 1 }, tools, () => h.finish.mock.calls.length < 1);
    expect(h.fail).toHaveBeenCalledWith("j1", "limio-san-xuat", "LLM bận");
    expect(h.finish).toHaveBeenCalledWith("j2", "limio-san-xuat");
  });
});

it("không có khoá máy vẽ thì không nhận việc tranh", () => {
  const items = (o: { storage: boolean; painter: boolean }) => lanesFor(o).flatMap((l) => l.items);
  expect(items({ storage: true, painter: true })).toContain("pictures");
  expect(items({ storage: true, painter: false })).not.toContain("pictures");
  expect(items({ storage: false, painter: true })).toEqual(["web", "exercises", "flashcards"]);
});
