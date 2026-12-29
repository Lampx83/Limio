import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ build: vi.fn(), create: vi.fn(), mget: vi.fn() }));
vi.mock("@feedbackme/core-lms", () => ({ buildDataQualityReport: m.build }));
vi.mock("@feedbackme/db", () => ({ prisma: { dataQualityReport: { create: m.create } } }));
vi.mock("@/lib/redis", () => ({ getRedis: () => ({ mget: m.mget }) }));

import { GET } from "./route";

const call = (auth?: string) => GET(new Request("http://x/api/cron/dq-check", { headers: auth ? { authorization: auth } : {} }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CRON_SECRET", "s");
  vi.stubEnv("RESEARCH_LOG_ENABLED", "true");
  m.build.mockResolvedValue({ learningEvents: { total: 3 } });
  m.mget.mockResolvedValue(["2", null]);
});
afterEach(() => vi.unstubAllEnvs());

describe("cron dq-check", () => {
  it("sai khoá, hoặc máy chưa đặt khoá, thì từ chối", async () => {
    expect((await call("Bearer sai")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call()).status).toBe(401);
    expect(m.build).not.toHaveBeenCalled();
  });

  it("máy không bật đo thì bỏ qua, không đọc DB", async () => {
    vi.stubEnv("RESEARCH_LOG_ENABLED", "");
    expect(await (await call("Bearer s")).json()).toEqual({ ok: true, skipped: "research_log_disabled" });
    expect(m.build).not.toHaveBeenCalled();
  });

  it("lưu báo cáo kèm số lần ghi hỏng", async () => {
    const r = await (await call("Bearer s")).json();
    expect(r).toMatchObject({ ok: true, report: { learningEvents: { total: 3 }, writeErrors: 2 } });
    expect(m.create.mock.calls[0]![0].data.report).toEqual(r.report);
  });

  it("Redis hỏng thì vẫn có báo cáo, số ghi hỏng để trống thay vì bằng 0", async () => {
    m.mget.mockRejectedValue(new Error("x"));
    expect((await (await call("Bearer s")).json()).report.writeErrors).toBeNull();
  });
});
