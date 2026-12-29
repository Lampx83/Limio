import { createReadStream, promises as fs } from "node:fs";
import { Readable, Transform } from "node:stream";
import { NextResponse } from "next/server";
import { localAbsPath, storageFor } from "./storage";
import type { StorageKey } from "./storage-keys";

/**
 * Helpers for the serving side of uploads.
 *
 * URLs in DB rows are flat (`/api/lesson-media/images/<filename>`); the
 * sharded on-disk key is reconstructed from the filename by the matching
 * `*KeyFromFilename` helper in `storage-keys.ts`. Routes pass the resulting
 * key here to read the blob.
 */

const SAFE_FILENAME = /^[A-Za-z0-9._-]+$/;

export function isSafeFilename(name: string): boolean {
  return SAFE_FILENAME.test(name) && !name.includes("..");
}

/**
 * Resolve a sharded storage key into a readable handle. Returns null when the
 * key is unparseable (caller already 403'd on bad filename) or the file is
 * missing.
 */
export async function resolveKey(
  key: StorageKey | null,
): Promise<{ get(): Promise<Buffer>; absPath: string | null } | null> {
  if (!key) return null;
  const adapter = storageFor(key);
  if (!(await adapter.exists(key.key))) return null;
  return {
    get: () => adapter.get(key.key),
    absPath: localAbsPath(key),
  };
}

/** SVG có thể chứa mã. Dùng làm ảnh (<img>) thì trình duyệt không chạy, nhưng mở thẳng địa chỉ tệp thì có, ngay trên tên miền của mình. */
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

/** Gắn tiêu đề an toàn cho tệp do người dùng tải lên: không cho đoán kiểu tệp, SVG mở thẳng thì không chạy mã. */
export function hardenUploadResponse<T extends Response>(res: T): T {
  res.headers.set("x-content-type-options", "nosniff");
  if (res.headers.get("content-type")?.startsWith("image/svg+xml")) res.headers.set("content-security-policy", SVG_CSP);
  return res;
}

function readableToWeb(stream: Readable): ReadableStream<Uint8Array> {
  if (typeof (Readable as unknown as { toWeb?: unknown }).toWeb === "function") {
    return (Readable as unknown as {
      toWeb: (s: Readable) => ReadableStream<Uint8Array>;
    }).toWeb(stream);
  }
  const anyStream = stream as unknown as AsyncIterable<Buffer>;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of anyStream) {
          controller.enqueue(new Uint8Array(chunk));
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}

/** Luồng S3 không nhả được byte nào cho bên đọc quá hạn này thì đóng; trình duyệt tự xin lại đoạn còn thiếu bằng Range. */
export const IDLE_STREAM_MS = 120_000;

/**
 * Bọc một luồng S3 để nó không giữ socket mãi khi không ai đọc: pool socket tới mỗi NAS có hạn (256 mỗi web), socket kẹt
 * không tự trả về (sự cố 05/12/2026). Đóng nguồn KHÔNG kèm lỗi, để việc bên đọc bỏ ngang không bị tính là NAS hỏng.
 */
export function closeIfIdle(source: Readable, idleMs = IDLE_STREAM_MS): Readable {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      source.destroy();
      out.destroy(new Error("idle_stream"));
    }, idleMs);
  };
  const out = new Transform({
    transform(chunk, _encoding, done) {
      arm();
      done(null, chunk);
    },
  });
  out.on("error", () => {});
  out.once("close", () => {
    clearTimeout(timer);
    if (!source.readableEnded) source.destroy();
  });
  source.once("error", (e) => out.destroy(e));
  source.once("close", () => {
    if (!source.readableEnded) out.destroy();
  });
  arm();
  source.pipe(out);
  return out;
}

/**
 * Stream a local file with HTTP Range support. Used by lesson video + PDF
 * serving where seek/scrub matters. When `absPath` is null (file lives on S3),
 * the caller should fall back to buffered get + 200 response.
 */
export async function streamWithRange(
  absPath: string,
  contentType: string,
  req: Request,
): Promise<NextResponse> {
  let stat;
  try {
    stat = await fs.stat(absPath);
  } catch {
    return new NextResponse("not_found", { status: 404 });
  }
  if (!stat.isFile()) return new NextResponse("not_found", { status: 404 });

  const total = stat.size;
  const range = req.headers.get("range");

  if (range) {
    const m = /^bytes=(\d+)-(\d+)?$/.exec(range);
    if (!m) {
      return new NextResponse("invalid_range", {
        status: 416,
        headers: { "content-range": `bytes */${total}` },
      });
    }
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : total - 1;
    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start > end ||
      start >= total
    ) {
      return new NextResponse("invalid_range", {
        status: 416,
        headers: { "content-range": `bytes */${total}` },
      });
    }
    const clampedEnd = Math.min(end, total - 1);
    const chunkSize = clampedEnd - start + 1;
    const body = req.method === "HEAD" ? null : readableToWeb(createReadStream(absPath, { start, end: clampedEnd }));
    return new NextResponse(body, {
      status: 206,
      headers: {
        "content-type": contentType,
        "content-length": String(chunkSize),
        "content-range": `bytes ${start}-${clampedEnd}/${total}`,
        "accept-ranges": "bytes",
        "cache-control": "public, max-age=604800, immutable",
      },
    });
  }

  const body = req.method === "HEAD" ? null : readableToWeb(createReadStream(absPath));
  return new NextResponse(body, {
    headers: {
      "content-type": contentType,
      "content-length": String(total),
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=604800, immutable",
    },
  });
}

/**
 * Stream một object trên S3 với hỗ trợ Range (tua video, tải tiếp PDF) mà không
 * nạp cả file vào RAM. Trả null khi adapter không stream được (file chỉ còn ở
 * fallback local, hoặc không phải S3) — caller rơi về `resolved.get()`.
 */
/** Đoạn tối đa một yêu cầu Range từ S3 (xem `streamStorageWithRange`). 8 MB ≈ vài chục giây video 720p. */
export const MAX_RANGE_BYTES = 8 * 1024 * 1024;

export async function streamStorageWithRange(
  key: StorageKey,
  contentType: string,
  req: Request,
): Promise<NextResponse | null> {
  const adapter = storageFor(key);
  if (!adapter.getRange) return null;

  const range = req.headers.get("range");
  let start = 0;
  let end: number | undefined;
  if (range) {
    const m = /^bytes=(\d+)-(\d+)?$/.exec(range);
    if (!m) return new NextResponse("invalid_range", { status: 416 });
    start = Number(m[1]);
    if (m[2]) end = Number(m[2]);
    if (end !== undefined && start > end) {
      return new NextResponse("invalid_range", { status: 416 });
    }
  }

  const total = await adapter.sizeOf(key.key);
  if (total === null) return null;
  if (start >= total) {
    return new NextResponse("invalid_range", {
      status: 416,
      headers: { "content-range": `bytes */${total}` },
    });
  }

  // Mỗi yêu cầu chỉ trả một đoạn vừa phải. Trình duyệt mở video bằng `Range: bytes=0-` (xin tới hết file);
  // nếu phục vụ trọn, mỗi người xem giữ một socket S3 suốt thời gian họ tạm dừng/đệm. Pool S3 của mỗi web có
  // hữu hạn socket, nên chục người mở video là pool đầy, mọi yêu cầu S3 sau xếp hàng tới khi Caddy cắt 5 phút
  // rồi coi cả web là hỏng → 503 toàn site (sự cố 09/11/2026). Trả 206 ngắn hơn đã xin là hợp lệ: trình duyệt
  // tự xin đoạn kế tiếp, còn socket được trả ngay sau mỗi đoạn.
  // Chỉ cắt khi client chủ động xin Range (206 cho phép trả ít hơn đã xin). Không có header Range thì phải trả
  // đủ file với 200 — cắt cụt rồi vẫn báo 200 là làm hỏng file tải về.
  const capped = range ? Math.min(end ?? total - 1, start + MAX_RANGE_BYTES - 1) : (end ?? total - 1);
  const respond = (body: ReadableStream<Uint8Array> | null, from: number, to: number, size: number) => {
    const headers: Record<string, string> = {
      "content-type": contentType,
      "content-length": String(to - from + 1),
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=604800, immutable",
    };
    if (range) headers["content-range"] = `bytes ${from}-${to}/${size}`;
    return new NextResponse(body, { status: range ? 206 : 200, headers });
  };
  // Next tự phục vụ HEAD bằng handler GET rồi bỏ thân trả về mà không đọc: mở luồng S3 ở đây là mất hẳn một socket.
  if (req.method === "HEAD") return respond(null, start, Math.min(capped, total - 1), total);

  const part = await adapter.getRange(key.key, start, capped);
  if (!part) return null;
  // Client đã bỏ đi trong lúc chờ kho: sự kiện abort không bắn lại nữa, phải tự đóng.
  if (req.signal?.aborted) {
    part.body.destroy();
    return new NextResponse(null, { status: 499 });
  }
  // Client ngắt giữa chừng (đóng tab, tua) thì đóng luôn luồng S3, không để socket treo tới khi đọc hết đoạn.
  req.signal?.addEventListener("abort", () => part.body.destroy(), { once: true });
  return respond(readableToWeb(closeIfIdle(part.body)), part.start, part.end, part.total);
}
