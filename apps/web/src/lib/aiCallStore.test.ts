import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ create: vi.fn(), incr: vi.fn(), exec: vi.fn() }));
vi.mock("@feedbackme/db", async (original) => ({ ...(await original<object>()), prisma: { aiCallLog: { create: m.create } } }));
vi.mock("./redis", () => {
  const chain = { incr: (k: string) => (m.incr(k), chain), expire: () => chain, exec: m.exec };
  return { getRedis: () => ({ multi: () => chain }) };
});

import { saveAiCall } from "./aiCallStore";
import { loggedFetch } from "./openaiClient";

const ctx = { feature: "ai_tutor.chat", userId: "u1" };
const tick = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("nhật ký lượt gọi AI", () => {
  it("mặc định tắt: trả đúng fetch gốc, không thêm lớp nào", () => {
    vi.stubEnv("RESEARCH_LOG_ENABLED", "");
    const base = vi.fn();
    expect(loggedFetch(ctx, base)).toBe(base);
  });

  it("bật: ghi một dòng mà không chờ DB", async () => {
    vi.stubEnv("RESEARCH_LOG_ENABLED", "true");
    m.create.mockReturnValue(new Promise(() => {})); // DB treo vô hạn
    const f = loggedFetch(ctx, async () => Response.json({ model: "m" }));
    const res = await f("https://h/v1/chat/completions", { method: "POST", body: '{"model":"x"}' });
    expect(await res.json()).toEqual({ model: "m" });
    expect(m.create.mock.calls[0]![0].data).toMatchObject({ feature: "ai_tutor.chat", modelRequested: "x", modelServed: "m" });
  });

  it("DB và Redis cùng hỏng: không ném lỗi; DB hỏng thì đếm vào Redis", async () => {
    m.create.mockRejectedValue(new Error("DB sập"));
    m.exec.mockRejectedValue(new Error("Redis sập"));
    expect(() => saveAiCall({} as never)).not.toThrow();
    await tick();
    expect(m.incr.mock.calls[0]![0]).toMatch(/^dq:ai_call_log:fail:\d{4}-\d\d-\d\d$/);
  });
});
