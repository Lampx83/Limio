import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { prisma } from "@feedbackme/db";
import { getOrCreateConversation, runChatTurn } from "../aiTutor/aiTutor";
import { ensureMonthlyGrant } from "../aiTutor/tokenWallet";

function fakeOpenai(promptTokens: number, completionTokens: number, seen?: OpenAI.Chat.ChatCompletionMessageParam[][]) {
  return {
    chat: {
      completions: {
        create: async (body: { messages: OpenAI.Chat.ChatCompletionMessageParam[] }) => {
          seen?.push(body.messages);
          return (async function* () {
            yield { choices: [{ delta: { content: "Trả lời." } }] };
            yield {
              choices: [],
              usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens },
            };
          })();
        },
      },
    },
  } as unknown as OpenAI;
}

async function setup(slug: string) {
  const user = await prisma.user.create({
    data: { email: `chg-${slug}@e.com`, passwordHash: "x", displayName: slug },
  });
  const course = await prisma.course.create({
    data: { slug: `chg-${slug}`, title: "C", description: "x" },
  });
  const mod = await prisma.module.create({
    data: { courseId: course.id, title: "M", orderIndex: 0 },
  });
  const lesson = await prisma.lesson.create({
    data: { moduleId: mod.id, title: "L", orderIndex: 0 },
  });
  const conv = await getOrCreateConversation(user.id, lesson.id);
  return { userId: user.id, convId: conv.id };
}

describe("AI tutor — trừ ví token", () => {
  it("mỗi lượt hỏi trừ số token của lượt hỏi khỏi hạn mức tháng và ghi sổ", async () => {
    const { userId, convId } = await setup("c1");
    const before = await ensureMonthlyGrant(userId);

    await runChatTurn({
      conversationId: convId,
      userId,
      userMessage: "hỏi",
      openai: fakeOpenai(300, 120),
    });

    const after = await prisma.aiTokenBalance.findUniqueOrThrow({ where: { userId } });
    // 420 token thật, trừ phần chữ của bài và mục lục hệ thống tự gửi kèm (ở đây chỉ có mục lục một bài, nên gần như trọn vẹn).
    const tru = before.monthlyRemaining - after.monthlyRemaining;
    expect(tru).toBeGreaterThan(400);
    expect(tru).toBeLessThanOrEqual(420);

    const ledger = await prisma.aiTokenLedger.findMany({
      where: { userId, kind: "consumption" },
    });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.amount).toBe(-tru);
  });

  it("vẫn chỉ ghi MỘT dòng AiUsageLog cho lượt hỏi (không đếm đôi)", async () => {
    const { userId, convId } = await setup("c2");
    await runChatTurn({
      conversationId: convId,
      userId,
      userMessage: "hỏi",
      openai: fakeOpenai(100, 50),
    });
    const logs = await prisma.aiUsageLog.findMany({ where: { userId } });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.turns).toBe(1);
    expect(logs[0]!.tokensInput + logs[0]!.tokensOutput).toBe(150);
  });
});

describe("AI tutor: câu bài tập", () => {
  it("lời nhắc 'chỉ gợi ý' đi kèm câu hỏi khi gọi mô hình, không lưu vào hội thoại; câu thường thì không kèm", async () => {
    const { userId, convId } = await setup("bt");
    const seen: OpenAI.Chat.ChatCompletionMessageParam[][] = [];
    const cau = "Đây là gì? A. Củng cố dương B. Củng cố âm C. Trừng phạt. Đáp án nào đúng ạ?";
    await runChatTurn({ conversationId: convId, userId, userMessage: cau, openai: fakeOpenai(300, 120, seen) });
    await runChatTurn({ conversationId: convId, userId, userMessage: "Củng cố âm là gì ạ?", openai: fakeOpenai(300, 120, seen) });

    expect(String(seen[0]!.at(-1)!.content)).toMatch(/HINTS ONLY/);
    expect(seen[0]!.at(-1)!.role).toBe("user");
    expect(JSON.stringify(seen[1])).not.toMatch(/HINTS ONLY/);
    const luu = await prisma.aiMessage.findMany({ where: { conversationId: convId, role: "user" }, orderBy: { createdAt: "asc" } });
    expect(luu[0]!.content).toBe(cau);
  });
});

describe("AI tutor: hỏi lại y câu cũ", () => {
  it("lần hỏi lại có lời nhắc giải thích cách khác; lần đầu và câu khác thì không", async () => {
    const { userId, convId } = await setup("lai");
    const seen: OpenAI.Chat.ChatCompletionMessageParam[][] = [];
    for (const q of ["Củng cố âm là gì ạ?", "củng cố âm là gì ạ", "Còn trừng phạt?"])
      await runChatTurn({ conversationId: convId, userId, userMessage: q, openai: fakeOpenai(300, 120, seen) });
    const cuoi = seen.map((m) => /asked the same question again/.test(String(m.at(-1)!.content)));
    expect(cuoi).toEqual([false, true, false]);
  });
});
