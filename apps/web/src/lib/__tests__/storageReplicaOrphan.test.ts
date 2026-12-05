import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReplicaReadAdapter, type RangeRead, type StorageAdapter } from "../storage";

const range = (body: Readable): RangeRead => ({ body, total: 10, start: 0, end: 9 });

describe("ReplicaReadAdapter — kho chính trả lời muộn", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("luồng về sau hạn chờ phải bị đóng, không thì socket kẹt vĩnh viễn (05/12/2026)", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const late = new Readable({ read() {} });
    const spare = new Readable({ read() {} });
    const primary = { getRange: () => new Promise<RangeRead>((r) => setTimeout(() => r(range(late)), 9_000)) } as unknown as StorageAdapter;
    const replica = { getRange: async () => range(spare) } as unknown as StorageAdapter;

    const pending = new ReplicaReadAdapter(primary, replica).getRange("k", 0, 9);
    await vi.advanceTimersByTimeAsync(4_100);
    expect((await pending)!.body).toBe(spare);
    expect(late.destroyed).toBe(false);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(late.destroyed).toBe(true);
    expect(spare.destroyed).toBe(false);
  });
});
