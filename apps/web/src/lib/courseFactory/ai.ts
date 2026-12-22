/** Đường gọi LLM tự host của máy soạn. Các hàm soạn (writer.ts) chỉ biết kiểu `Ask`, nên thử được mà không cần database. */
import type OpenAI from "openai";
import { prisma } from "@feedbackme/db";
import { DEFAULT_MODEL, assertWithinCaps, callJsonModel, recordAiUsage, type UserPrompt } from "@feedbackme/core-feedback";

export type AskRequest = { system: string; user: UserPrompt; name: string; schema: Record<string, unknown>; maxTokens: number };
export type Ask = <T>(request: AskRequest) => Promise<T>;

/** Ghi lượng dùng dưới tên chủ khoá nhưng không trừ ví của họ: đây là việc máy chạy nền do quản trị bấm. */
export function productionAsk(userId: string, openai: OpenAI): Ask {
  return async <T>({ system, user, name, schema, maxTokens }: AskRequest) => {
    await assertWithinCaps(userId, prisma, "production");
    const { data, inputTokens, outputTokens } = await callJsonModel<T>(openai, DEFAULT_MODEL, system, user, name, schema, maxTokens);
    await recordAiUsage(userId, DEFAULT_MODEL, inputTokens, outputTokens, prisma, false);
    return data;
  };
}
