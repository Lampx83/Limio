import { afterEach, describe, expect, it, vi } from "vitest";
import { transactionOptions } from "@feedbackme/db";

afterEach(() => vi.unstubAllEnvs());

describe("hạn của giao dịch cơ sở dữ liệu", () => {
  it("giữ mặc định của Prisma khi không đặt gì (trang web)", () => {
    vi.stubEnv("PRISMA_TX_TIMEOUT_MS", "");
    expect(transactionOptions()).toBeUndefined();
  });

  it("máy sản xuất được chờ lâu hơn khi ổ đĩa của máy chủ bận", () => {
    vi.stubEnv("PRISMA_TX_TIMEOUT_MS", "30000");
    expect(transactionOptions()).toEqual({ timeout: 30_000, maxWait: 10_000 });
  });

  it("giá trị sai thì bỏ qua, không làm hỏng cả ứng dụng", () => {
    vi.stubEnv("PRISMA_TX_TIMEOUT_MS", "ba mươi giây");
    expect(transactionOptions()).toBeUndefined();
  });
});
