/**
 * Nhật ký từng lượt gọi AI (docs/du-lieu-nghien-cuu.md). Bọc `fetch` của client nên mọi đường gọi đều được ghi, kể cả
 * lượt lỗi, mà nơi gọi không phải nhớ ghi. KHÔNG bao giờ mang nội dung: chỉ mã, số đếm, thời gian, tên mô hình.
 *
 * Khác `AiUsageLog`: bảng đó là số gộp theo ngày để tính hạn mức và ví token, giữ nguyên.
 */

export interface AiCallContext {
  /** Tính năng gọi AI, dạng `nhom.viec`, vd `oral_exam.turn`. */
  feature: string;
  /** Người bấm (lấy từ phiên đăng nhập ở server); null = máy chạy nền. */
  userId: string | null;
  /** Bản ghi gốc của lượt gọi, vd refType `exam_attempt`, để dò lại mà không phải chép nội dung. */
  refType?: string;
  refId?: string;
  /** Phiên bản lời đề, khi tính năng có đánh số. */
  promptVersion?: string;
  /** true = tầng dự phòng đang chạy thay tầng chính. */
  fallback?: boolean;
}

export type AiCallKind = "chat" | "embedding" | "stt" | "tts" | "other";

export interface AiCallRecord {
  feature: string;
  userId: string | null;
  refType: string | null;
  refId: string | null;
  promptVersion: string | null;
  fallback: boolean | null;
  kind: AiCallKind;
  provider: "self_hosted" | "openai";
  modelRequested: string | null;
  /** Mô hình máy chủ báo đã trả lời; null = máy chủ không báo. */
  modelServed: string | null;
  tokensInput: number | null;
  tokensOutput: number | null;
  /** Từ lúc gọi tới khi nhận hết phản hồi, gồm cả thời gian chờ hàng đợi và thử lại. */
  latencyMs: number;
  status: "ok" | "error" | "aborted";
  httpStatus: number | null;
  /** `http_<mã>` hoặc TÊN lớp lỗi — không ghi thông điệp vì có thể chứa nội dung người dùng. */
  errorCode: string | null;
}

function kindOf(pathname: string): AiCallKind {
  if (pathname.endsWith("/chat/completions")) return "chat";
  if (pathname.endsWith("/embed") || pathname.endsWith("/embeddings")) return "embedding";
  if (pathname.endsWith("/transcriptions") || pathname.endsWith("/analyze")) return "stt";
  if (pathname.endsWith("/speech")) return "tts";
  return "other";
}

function requestedModel(body: unknown): string | null {
  if (typeof body === "string") {
    const model = /"model"\s*:\s*"([^"\\]{1,120})"/.exec(body)?.[1];
    if (model) return model;
    // Dịch vụ đọc của NEU không có tham số mô hình: giọng là thứ duy nhất phân biệt các lượt đọc.
    const voice = /"voice"\s*:\s*"([^"\\]{1,100})"/.exec(body)?.[1];
    return voice ? `voice:${voice}` : null;
  }
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    const m = body.get("model");
    return typeof m === "string" ? m.slice(0, 120) : null;
  }
  return null;
}

const HEAD_CHARS = 4_000;
const TAIL_CHARS = 4_000;

function lastInt(text: string, key: string): number | null {
  const all = [...text.matchAll(new RegExp(`"${key}"\\s*:\\s*(\\d{1,9})`, "g"))];
  return all.length ? Number(all[all.length - 1]![1]) : null;
}

/** Chuyển tiếp nguyên từng byte; chỉ giữ một đoạn đầu và đuôi ngắn để đọc tên mô hình và số token. */
function passThrough(body: ReadableStream<Uint8Array>, done: (status: "ok" | "error" | "aborted", head: string, tail: string, e?: unknown) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let head = "";
  let tail = "";
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        try {
          const { done: end, value } = await reader.read();
          if (end) {
            done("ok", head, tail);
            controller.close();
            return;
          }
          const text = decoder.decode(value, { stream: true });
          if (head.length < HEAD_CHARS) head += text.slice(0, HEAD_CHARS - head.length);
          tail = (tail + text).slice(-TAIL_CHARS);
          controller.enqueue(value);
        } catch (e) {
          done("error", head, tail, e);
          controller.error(e);
        }
      },
      async cancel(reason) {
        done("aborted", head, tail);
        await reader.cancel(reason);
      },
    },
    { highWaterMark: 0 },
  );
}

export function withAiCallLog(
  base: typeof fetch,
  ctx: AiCallContext,
  sink: (r: AiCallRecord) => void,
  now: () => number = () => Date.now(),
): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const kind = kindOf(url.pathname);
    const startedAt = now();
    let written = false;
    const write = (r: Partial<AiCallRecord> & Pick<AiCallRecord, "status">) => {
      if (written) return;
      written = true;
      try {
        sink({
          feature: ctx.feature,
          userId: ctx.userId,
          refType: ctx.refType ?? null,
          refId: ctx.refId ?? null,
          promptVersion: ctx.promptVersion ?? null,
          fallback: ctx.fallback ?? null,
          kind,
          // Chat luôn được chuyển sang LLM tự host dù URL gốc của SDK là OpenAI (core-feedback llm.ts).
          provider: kind !== "chat" && url.hostname === "api.openai.com" ? "openai" : "self_hosted",
          modelRequested: requestedModel(init?.body),
          modelServed: null,
          tokensInput: null,
          tokensOutput: null,
          latencyMs: Math.round(now() - startedAt),
          httpStatus: null,
          errorCode: null,
          ...r,
        });
      } catch {
        // Ghi nhật ký hỏng không được làm hỏng lượt gọi AI; nơi ghi tự đếm lỗi của nó.
      }
    };

    let res: Response;
    try {
      res = await base(input, init);
    } catch (e) {
      const name = e instanceof Error ? e.name : "unknown";
      write({ status: name === "AbortError" ? "aborted" : "error", errorCode: name.slice(0, 60) });
      throw e;
    }
    if (!res.ok) {
      write({ status: "error", httpStatus: res.status, errorCode: `http_${res.status}` });
      return res;
    }
    if (!res.body || kind === "tts" || kind === "other") {
      write({ status: "ok", httpStatus: res.status });
      return res;
    }
    const body = passThrough(res.body, (status, head, tail, e) =>
      write({
        status,
        httpStatus: res.status,
        errorCode: status === "error" ? (e instanceof Error ? e.name.slice(0, 60) : "stream_failed") : null,
        modelServed: /"model"\s*:\s*"([^"\\]{1,120})"/.exec(head)?.[1] ?? null,
        tokensInput: lastInt(tail, "prompt_tokens") ?? lastInt(tail, "prompt_eval_count"),
        tokensOutput: lastInt(tail, "completion_tokens"),
      }),
    );
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
}
