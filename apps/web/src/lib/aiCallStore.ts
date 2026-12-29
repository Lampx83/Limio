import { prisma } from "@feedbackme/db";
import type { AiCallRecord } from "./aiCallLog";
import { getRedis } from "./redis";

/**
 * Công tắc thu dữ liệu đo lường (docs/du-lieu-nghien-cuu.md). Mặc định TẮT: cùng mã chạy ở nhiều máy chủ, chỉ máy đặt
 * RESEARCH_LOG_ENABLED=true mới ghi. Tắt nhanh: đổi biến rồi tạo lại container web.
 */
export function isResearchLogEnabled(): boolean {
  return process.env.RESEARCH_LOG_ENABLED === "true";
}

/** Khoá Redis đếm số dòng ghi hỏng trong ngày (UTC); dq-check đọc lại. */
export const writeFailKey = (day: string) => `dq:ai_call_log:fail:${day}`;

/** Ghi không chờ: DB chậm hay sập cũng không giữ người dùng lại. */
export function saveAiCall(record: AiCallRecord): void {
  void prisma.aiCallLog.create({ data: record }).catch(async (e: unknown) => {
    console.warn("[ai-call-log] không ghi được:", (e as { code?: string }).code ?? (e as Error).name);
    try {
      const key = writeFailKey(new Date().toISOString().slice(0, 10));
      await getRedis().multi().incr(key).expire(key, 8 * 86_400).exec();
    } catch {
      // Redis cũng hỏng thì còn dòng log ở trên.
    }
  });
}
