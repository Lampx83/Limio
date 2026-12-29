import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { prisma } from "@feedbackme/db";
import { buildLessonContext, buildSystemPrompt, getOrCreateConversation, runChatTurn } from "../aiTutor/aiTutor";
import { ensureMonthlyGrant } from "../aiTutor/tokenWallet";

function fakeOpenai(promptTokens = 1000, completionTokens = 100) {
  const calls: Array<{ messages: OpenAI.Chat.ChatCompletionMessageParam[]; max_tokens?: number }> = [];
  const client = {
    chat: {
      completions: {
        create: async (args: { messages: OpenAI.Chat.ChatCompletionMessageParam[]; max_tokens?: number }) => {
          calls.push(args);
          return (async function* () {
            yield { choices: [{ delta: { content: "Trả lời." } }] };
            yield { choices: [], usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens } };
          })();
        },
      },
    },
  } as unknown as OpenAI;
  return { client, calls };
}

async function setup(slug: string) {
  const user = await prisma.user.create({ data: { email: `ctx-${slug}@e.com`, passwordHash: "x", displayName: slug } });
  const course = await prisma.course.create({ data: { slug: `ctx-${slug}`, title: "Thiết kế UI/UX", description: "x" } });
  const m1 = await prisma.module.create({ data: { courseId: course.id, title: "Chương 5", orderIndex: 0 } });
  const m2 = await prisma.module.create({ data: { courseId: course.id, title: "Chương 6", orderIndex: 1 } });
  const lesson = await prisma.lesson.create({ data: { moduleId: m1.id, title: "Bài 5.2 Màu sắc", orderIndex: 0 } });
  await prisma.lesson.create({ data: { moduleId: m2.id, title: "Bài 6.1 Kiểm thử khả dụng", orderIndex: 0 } });
  await prisma.lesson.create({ data: { moduleId: m2.id, title: "Bài nháp chưa mở", orderIndex: 1, isHidden: true } });
  return { userId: user.id, lessonId: lesson.id };
}

describe("ngữ cảnh bài học của trợ giảng AI", () => {
  it("có nội dung richtext, bỏ khối ẩn và ghi chú giảng viên", async () => {
    const { userId, lessonId } = await setup("a");
    await prisma.contentItem.createMany({
      data: [
        { lessonId, type: "richtext", orderIndex: 0, payload: { html: "<p>Tương phản tối thiểu 4.5:1</p>" } },
        { lessonId, type: "richtext", orderIndex: 1, payload: { html: "<p>Khối đang ẩn</p>" }, isHidden: true },
        { lessonId, type: "markdown", orderIndex: 2, payload: { body: "Markdown đang ẩn" }, isHidden: true },
        { lessonId, type: "teacher_note", orderIndex: 3, payload: { html: "<p>Đáp án đúng là B</p>" } },
      ],
    });
    const ctx = await buildLessonContext(userId, lessonId);
    expect(ctx.contextText).toContain("Tương phản tối thiểu 4.5:1");
    expect(ctx.contextText).not.toMatch(/đang ẩn|Đáp án đúng/);
  });

  it("có mục lục khoá học, không nêu bài đang ẩn", async () => {
    const { userId, lessonId } = await setup("b");
    const ctx = await buildLessonContext(userId, lessonId);
    expect(ctx.outline).toContain("Bài 6.1 Kiểm thử khả dụng");
    expect(ctx.outline).not.toContain("Bài nháp chưa mở");
    expect(buildSystemPrompt(ctx)).toContain("Bài 6.1 Kiểm thử khả dụng");
  });

  it("kỹ năng chưa có dữ liệu thì không gọi là yếu", async () => {
    const { userId, lessonId } = await setup("c");
    const skill = await prisma.skill.create({ data: { code: `lesson.${lessonId}`, name: "Màu sắc" } });
    await prisma.contentSkillMapping.create({ data: { contentType: "lesson", contentId: lessonId, skillId: skill.id } });
    const ctx = await buildLessonContext(userId, lessonId);
    expect(ctx.skillStates).toEqual([]);
    expect(buildSystemPrompt(ctx)).not.toContain("Weak:");
  });

  it("chữ của bài đưa kèm KHÔNG trừ vào ví người học, nhưng nhật ký vẫn ghi đủ", async () => {
    const { userId, lessonId } = await setup("d");
    await prisma.contentItem.create({ data: { lessonId, type: "richtext", orderIndex: 0, payload: { html: `<p>${"nội dung bài ".repeat(600)}</p>` } } });
    const before = await ensureMonthlyGrant(userId);
    const conv = await getOrCreateConversation(userId, lessonId);
    await runChatTurn({ conversationId: conv.id, userId, userMessage: "hỏi", openai: fakeOpenai(3000, 100).client });
    const after = await prisma.aiTokenBalance.findUniqueOrThrow({ where: { userId } });
    const tru = before.monthlyRemaining - after.monthlyRemaining;
    expect(tru).toBeGreaterThan(100);
    expect(tru).toBeLessThan(2200);
    const log = await prisma.aiUsageLog.findFirstOrThrow({ where: { userId } });
    expect(log.tokensInput).toBe(3000);
  });

  it("đủ chỗ cho câu trả lời dài", async () => {
    const { userId, lessonId } = await setup("e");
    const conv = await getOrCreateConversation(userId, lessonId);
    const f = fakeOpenai();
    await runChatTurn({ conversationId: conv.id, userId, userMessage: "hỏi", openai: f.client });
    expect(f.calls[0]!.max_tokens).toBeGreaterThanOrEqual(1400);
  });
});
