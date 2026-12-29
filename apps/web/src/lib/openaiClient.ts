import OpenAI from "openai";
import { getIntegrationSecret, IntegrationError } from "@feedbackme/core-lms";
import { createChatRoutingFetch, isSelfHostedChat } from "@feedbackme/core-feedback";
import { withAiCallLog, type AiCallContext } from "./aiCallLog";
import { isResearchLogEnabled, saveAiCall } from "./aiCallStore";
import { createResilientFetch } from "./openaiResilience";

function intFromEnv(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// Dùng chung 1 hàm fetch (⇒ 1 semaphore) cho cả tiến trình; nếu mỗi client
// tự có semaphore thì giới hạn đồng thời vô nghĩa. Lưu trên globalThis để
// sống sót qua HMR ở dev.
const globalForOpenai = globalThis as unknown as { openaiFetch?: typeof fetch };

function sharedFetch(): typeof fetch {
  // Chat → vLLM tự host, còn lại (embeddings/STT/TTS) → OpenAI; xem core-feedback llm.ts.
  globalForOpenai.openaiFetch ??= createResilientFetch({
    baseFetch: createChatRoutingFetch(),
    maxConcurrent: intFromEnv("OPENAI_MAX_CONCURRENCY", 20),
    maxRetries: intFromEnv("OPENAI_MAX_RETRIES", 4),
    queueTimeoutMs: intFromEnv("OPENAI_QUEUE_TIMEOUT_MS", 20_000),
    baseDelayMs: 500,
    maxDelayMs: 20_000,
  });
  return globalForOpenai.openaiFetch;
}

/**
 * `fetch` có ghi nhật ký từng lượt gọi AI (`AiCallLog`), cho đường không đi qua SDK OpenAI (embeddings, NEU TTS, máy
 * chuyển chữ nội bộ). Tắt RESEARCH_LOG_ENABLED ⇒ trả nguyên fetch gốc, không thêm một lớp nào.
 */
export function loggedFetch(ctx: AiCallContext, base: typeof fetch = fetch): typeof fetch {
  return isResearchLogEnabled() ? withAiCallLog(base, ctx, saveAiCall) : base;
}

/**
 * MỌI chỗ trong apps/web cần OpenAI phải tạo client qua đây (không
 * `new OpenAI(...)` trực tiếp) để được giới hạn đồng thời + retry 429.
 * `maxRetries: 0` vì việc retry đã do lớp fetch làm — để SDK retry nữa sẽ
 * nhân đôi số lần thử và bỏ qua semaphore.
 * `ctx` bắt buộc: thiếu tên tính năng thì lượt gọi vô hình khi đo (docs/du-lieu-nghien-cuu.md).
 */
export function createOpenaiClient(apiKey: string, ctx: AiCallContext): OpenAI {
  return new OpenAI({ apiKey, maxRetries: 0, timeout: 120_000, fetch: loggedFetch(ctx, sharedFetch()) });
}

/** Phản hồi chuẩn cho route JSON khi OpenAI quá tải (route SSE tự `send("error")`). */
export function openaiBusyResponse(): Response {
  return Response.json({ error: "openai_busy" }, { status: 503, headers: { "retry-after": "5" } });
}

/**
 * Key cho client CHỈ dùng chat. Chat chạy trên LLM tự host nên không cần OpenAI
 * key: dùng placeholder (SDK bắt buộc có apiKey; header Authorization bị bỏ
 * trước khi gửi đi, xem createChatRoutingFetch). Route cần embeddings/STT/TTS
 * KHÔNG dùng hàm này — vẫn phải có key OpenAI thật.
 * Chưa đặt LLM_BASE_URL ⇒ ném IntegrationError "key_not_found" để các route
 * hiện có trả 503 `openai_not_configured` như khi thiếu cấu hình AI.
 */
export async function getChatOnlyApiKey(): Promise<string> {
  if (!isSelfHostedChat()) throw new IntegrationError("key_not_found", { reason: "llm_base_url_missing" });
  return "self-hosted-llm";
}

/**
 * Client chat. Throws "openai_not_configured" khi chưa đặt LLM_BASE_URL. Truyền
 * `needsOpenaiKey` khi caller còn dùng Whisper/TTS/embeddings — những thứ đó
 * vẫn là OpenAI nên cần key thật.
 */
export async function getOpenaiClient(opts: AiCallContext & { needsOpenaiKey?: boolean }): Promise<OpenAI> {
  let key: string;
  try {
    key = opts.needsOpenaiKey ? await getIntegrationSecret("openai") : await getChatOnlyApiKey();
  } catch (e) {
    if (e instanceof IntegrationError && e.code === "key_not_found") {
      throw new Error("openai_not_configured");
    }
    throw e;
  }
  return createOpenaiClient(key, opts);
}
