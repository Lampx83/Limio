import { expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ caps: vi.fn(), record: vi.fn() }));
vi.mock("@feedbackme/db", () => ({ prisma: "db" }));
vi.mock("@feedbackme/core-feedback", () => ({
  DEFAULT_MODEL: "qwen",
  assertWithinCaps: h.caps,
  recordAiUsage: h.record,
  callJsonModel: async () => ({ data: { ok: 1 }, inputTokens: 10, outputTokens: 2 }),
}));

import { productionAsk } from "./ai";

it("máy chạy nền: vẫn xét trần chung và ghi nhật ký, nhưng không trừ ví của chủ khoá", async () => {
  const ask = productionAsk("u1", {} as never);
  expect(await ask({ system: "s", user: "u", name: "n", schema: {}, maxTokens: 5 })).toEqual({ ok: 1 });
  expect(h.caps).toHaveBeenCalledWith("u1", "db", "production");
  expect(h.record).toHaveBeenCalledWith("u1", "qwen", 10, 2, "db", false);
});
