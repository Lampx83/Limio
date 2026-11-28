import { beforeEach, describe, expect, it, vi } from "vitest";

const assertUsageQuota = vi.fn();

vi.mock("@feedbackme/core-lms", () => {
  class PlanLimitError extends Error {
    details: unknown;
    constructor(details: unknown) {
      super("plan_limit_reached");
      this.details = details;
    }
  }
  return { assertUsageQuota: (...a: unknown[]) => assertUsageQuota(...a), PlanLimitError };
});

import { PlanLimitError } from "@feedbackme/core-lms";
import { assertStorageQuotaResponse } from "./storageQuota";

beforeEach(() => {
  assertUsageQuota.mockReset();
});

describe("assertStorageQuotaResponse", () => {
  it("được phép ⇒ null, tăng theo MB làm tròn lên", async () => {
    assertUsageQuota.mockResolvedValue({ allowed: true });
    expect(await assertStorageQuotaResponse("u1", 1.5 * 1024 * 1024)).toBeNull();
    expect(assertUsageQuota).toHaveBeenCalledWith({ userId: "u1" }, "storage.mb", { increment: 2 });
  });

  it("tệp rất nhỏ vẫn tính 1 MB", async () => {
    assertUsageQuota.mockResolvedValue({ allowed: true });
    await assertStorageQuotaResponse("u1", 10);
    expect(assertUsageQuota).toHaveBeenCalledWith({ userId: "u1" }, "storage.mb", { increment: 1 });
  });

  it("hết hạn mức ⇒ 409 plan_limit_reached kèm details", async () => {
    const details = { key: "storage.mb", limit: 2048, used: 2048, source: "individual", planKey: "free" };
    assertUsageQuota.mockImplementation(async () => {
      throw new (PlanLimitError as new (d: unknown) => Error)(details);
    });
    const res = await assertStorageQuotaResponse("u1", 1024);
    expect(res?.status).toBe(409);
    expect(await res?.json()).toEqual({ error: "plan_limit_reached", details });
  });

  it("lỗi khác được ném lại", async () => {
    assertUsageQuota.mockImplementation(async () => {
      throw new Error("boom");
    });
    await expect(assertStorageQuotaResponse("u1", 1024)).rejects.toThrow("boom");
  });
});
