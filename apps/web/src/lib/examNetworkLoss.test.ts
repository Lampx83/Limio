import { describe, expect, it, vi } from "vitest";
import { createNetworkLossReporter } from "./examNetworkLoss";

const T0 = Date.UTC(2026, 11, 29, 3, 0, 0);

describe("createNetworkLossReporter", () => {
  it("lúc đang mất mạng thì chưa gửi; có mạng lại mới gửi, kèm số giây và giờ mất", async () => {
    let now = T0;
    const send = vi.fn(async () => true);
    const r = createNetworkLossReporter(send, () => now);
    r.lost();
    expect(send).not.toHaveBeenCalled();
    now = T0 + 42_000;
    await r.restored();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ offlineSec: 42, lostAt: new Date(T0).toISOString() });
  });

  it("trình duyệt báo mất mạng hai lần liền thì tính từ lần đầu", async () => {
    let now = T0;
    const send = vi.fn(async () => true);
    const r = createNetworkLossReporter(send, () => now);
    r.lost();
    now = T0 + 10_000;
    r.lost();
    now = T0 + 30_000;
    await r.restored();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ offlineSec: 30 }));
  });

  it("gửi hỏng thì giữ lại, lần có mạng sau gửi đúng số giây cũ, chỉ gửi một lần", async () => {
    let now = T0;
    const send = vi.fn<(p: unknown) => Promise<boolean>>().mockResolvedValueOnce(false).mockResolvedValue(true);
    const r = createNetworkLossReporter(send, () => now);
    r.lost();
    now = T0 + 5_000;
    await r.restored();
    now = T0 + 60_000;
    await r.restored();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ offlineSec: 5 }));
    await r.restored();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("có mạng mà trước đó không mất thì không gửi gì", async () => {
    const send = vi.fn(async () => true);
    await createNetworkLossReporter(send).restored();
    expect(send).not.toHaveBeenCalled();
  });
});
