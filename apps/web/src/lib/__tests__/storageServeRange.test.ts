import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: Array<{ start: number; end?: number }> = [];
let lastBody: Readable | null = null;
const TOTAL = 100 * 1024 * 1024;

vi.mock("../storage", () => ({
  localAbsPath: () => null,
  storageFor: () => ({
    getRange: async (_key: string, start: number, end?: number) => {
      calls.push({ start, end });
      lastBody = Readable.from([Buffer.alloc(8)]);
      return { body: lastBody, total: TOTAL, start, end: end ?? TOTAL - 1 };
    },
    sizeOf: async () => TOTAL,
  }),
}));

import { MAX_RANGE_BYTES, closeIfIdle, streamStorageWithRange, streamWithRange } from "../storage-serve";

const key = { layer: "public", key: "lesson-media/videos/2026/09/x.mp4" } as never;
const req = (range?: string, signal?: AbortSignal) =>
  new Request("http://x/video", { headers: range ? { range } : {}, signal });

describe("streamStorageWithRange — mỗi yêu cầu chỉ giữ socket S3 cho một đoạn ngắn", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("`bytes=0-` (trình duyệt xin tới hết file) bị cắt còn MAX_RANGE_BYTES, trả 206 đúng Content-Range", async () => {
    const res = await streamStorageWithRange(key, "video/mp4", req("bytes=0-"));
    expect(res?.status).toBe(206);
    expect(calls[0]).toEqual({ start: 0, end: MAX_RANGE_BYTES - 1 });
    expect(res?.headers.get("content-length")).toBe(String(MAX_RANGE_BYTES));
    expect(res?.headers.get("content-range")).toBe(`bytes 0-${MAX_RANGE_BYTES - 1}/${TOTAL}`);
  });

  it("không có header Range: trả đủ file với 200, không cắt cụt", async () => {
    const res = await streamStorageWithRange(key, "video/mp4", req());
    expect(res?.status).toBe(200);
    expect(calls[0]).toEqual({ start: 0, end: TOTAL - 1 });
    expect(res?.headers.get("content-length")).toBe(String(TOTAL));
    expect(res?.headers.has("content-range")).toBe(false);
  });

  it("đoạn nhỏ hơn giới hạn giữ nguyên", async () => {
    await streamStorageWithRange(key, "video/mp4", req("bytes=100-199"));
    expect(calls[0]).toEqual({ start: 100, end: 199 });
  });

  it("đoạn cuối file không vượt tổng dung lượng", async () => {
    const res = await streamStorageWithRange(key, "video/mp4", req(`bytes=${TOTAL - 10}-`));
    expect(calls[0]!.end).toBe(TOTAL - 1);
    expect(res?.headers.get("content-length")).toBe("10");
  });

  it("client ngắt giữa chừng thì luồng S3 bị đóng (không giữ socket)", async () => {
    const ac = new AbortController();
    await streamStorageWithRange(key, "video/mp4", req("bytes=0-", ac.signal));
    expect(lastBody!.destroyed).toBe(false);
    ac.abort();
    expect(lastBody!.destroyed).toBe(true);
  });

  // 05/12/2026: ba web giữ kín 256 socket S3 mỗi cái vì mở luồng rồi không ai đọc.
  it("HEAD chỉ trả header, không mở luồng S3", async () => {
    const res = await streamStorageWithRange(key, "video/mp4", new Request("http://x/video", { method: "HEAD" }));
    expect(calls).toHaveLength(0);
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-length")).toBe(String(TOTAL));
    expect(res?.body).toBeNull();
  });

  it("HEAD kèm Range trả 206 đúng đoạn, vẫn không mở luồng", async () => {
    const res = await streamStorageWithRange(key, "video/mp4", new Request("http://x/video", { method: "HEAD", headers: { range: "bytes=100-199" } }));
    expect(calls).toHaveLength(0);
    expect(res?.status).toBe(206);
    expect(res?.headers.get("content-range")).toBe(`bytes 100-199/${TOTAL}`);
    expect(res?.headers.get("content-length")).toBe("100");
  });

  it("HEAD với file trên đĩa cũng không mở luồng đọc", async () => {
    const path = join(tmpdir(), `head-${process.pid}.bin`);
    writeFileSync(path, Buffer.alloc(10));
    const res = await streamWithRange(path, "video/mp4", new Request("http://x/video", { method: "HEAD" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-length")).toBe("10");
    expect(res.body).toBeNull();
  });

  it("client đã ngắt trước khi kho trả lời thì luồng S3 bị đóng ngay", async () => {
    const ac = new AbortController();
    ac.abort();
    await streamStorageWithRange(key, "video/mp4", req("bytes=0-", ac.signal));
    expect(lastBody!.destroyed).toBe(true);
  });
});

describe("closeIfIdle — luồng không ai đọc không được giữ socket mãi", () => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const source = () => new Readable({ highWaterMark: 4, read() { this.push(Buffer.alloc(1024)); } });

  it("không ai đọc quá hạn → đóng luồng nguồn", async () => {
    const src = source();
    const out = closeIfIdle(src, 30);
    out.on("error", () => {});
    await wait(120);
    expect(src.destroyed).toBe(true);
    expect(out.destroyed).toBe(true);
  });

  it("đang được đọc đều thì giữ nguyên, đọc đủ byte", async () => {
    let n = 0;
    const src = new Readable({ read() { setTimeout(() => this.push(n++ < 6 ? Buffer.alloc(10) : null), 15); } });
    let got = 0;
    for await (const chunk of closeIfIdle(src, 60)) got += (chunk as Buffer).length;
    expect(got).toBe(60);
  });

  it("bên đọc bỏ ngang thì nguồn cũng đóng", async () => {
    const src = source();
    const out = closeIfIdle(src, 5_000);
    out.destroy();
    await wait(20);
    expect(src.destroyed).toBe(true);
  });
});
