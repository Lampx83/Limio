import type OpenAI from "openai";
import { prisma } from "@feedbackme/db";
import { AiGenerationError, DEFAULT_MODEL, assertWithinCaps, callJsonModel, recordAiUsage } from "@feedbackme/core-feedback";
import { cleanOutline, lessonCount, outlinePrompt, type CourseOutline, type OutlineInput } from "./outline";

const SYSTEM = [
  "Bạn là người thiết kế chương trình học. Từ tên khoá, mô tả người học và tài liệu (nếu có), soạn dàn bài gồm các chương, mỗi chương gồm các bài.",
  "Mỗi bài dạy một ý, học xong trong một buổi ngắn; sắp từ dễ đến khó.",
  "Có tài liệu thì bám theo tài liệu, không thêm phần ngoài phạm vi của nó.",
  "Viết bằng tiếng Việt, trừ khi giảng viên yêu cầu ngôn ngữ khác. Không đánh số trong tên chương, tên bài.",
  "Trả JSON { chapters: [{ title, lessons: [tên bài] }] }.",
].join(" ");

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    chapters: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { title: { type: "string" }, lessons: { type: "array", items: { type: "string" } } },
        required: ["title", "lessons"],
      },
    },
  },
  required: ["chapters"],
};

/** AI soạn (hoặc soạn lại) dàn bài của cả khoá. */
export async function draftOutline(userId: string, input: OutlineInput, openai: OpenAI): Promise<CourseOutline> {
  await assertWithinCaps(userId, prisma, "generator");
  const { data, inputTokens, outputTokens } = await callJsonModel<unknown>(
    openai,
    DEFAULT_MODEL,
    SYSTEM,
    outlinePrompt(input),
    "course_outline",
    SCHEMA,
    6000,
  );
  await recordAiUsage(userId, DEFAULT_MODEL, inputTokens, outputTokens, prisma);
  const outline = cleanOutline(data);
  if (!lessonCount(outline)) throw new AiGenerationError("openai_error", "empty_outline");
  return outline;
}
