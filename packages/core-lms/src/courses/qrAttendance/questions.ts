/**
 * Cài đặt phiên và câu hỏi của điểm danh QR (hàm thuần). Câu hỏi được chụp vào phiên lúc mở nên sửa ngân hàng sau đó
 * không đổi bài của lớp đang làm.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ExamQuestionType } from "@feedbackme/db";
import { gradeExamAnswer } from "../../exam/grading";
import { toPublicQuestionConfig } from "../../exam/public-config";
import { seededShuffle } from "../../exam/public-tokens";
import { configSchemaForType } from "../../exam/schemas";
import { QR_MAX_QUESTIONS } from "./constants";
import { QrAttendanceError } from "./errors";

export interface QrSettings {
  perStudent: number;
  durationSec: number;
  intakeMin: number;
  minCorrect: number;
  requireRescan: boolean;
}

export interface QrQuestion {
  id: string;
  type: ExamQuestionType;
  prompt: string;
  config: unknown;
  points: number;
  bankQuestionId: string | null;
}

export interface QrQuickInput {
  kind: "single" | "multi";
  prompt: string;
  options: Array<{ label: string; isCorrect: boolean }>;
}

export interface QrStudentQuestion {
  id: string;
  type: ExamQuestionType;
  prompt: string;
  points: number;
  config: Record<string, unknown>;
  optionOrder?: string[];
}

function parse<T extends z.ZodTypeAny>(schema: T, raw: unknown): z.infer<T> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new QrAttendanceError("validation_failed", r.error.flatten());
  return r.data;
}

const MIN_DURATION = 15;
const MAX_DURATION = 900;
const DEFAULT_SEC_PER_QUESTION = 30;

const SettingsInput = z.object({
  perStudent: z.number().int().min(1).optional(),
  durationSec: z.number().int().min(MIN_DURATION).max(MAX_DURATION).optional(),
  intakeMin: z.number().int().min(1).max(30).default(5),
  minCorrect: z.number().int().min(0).default(0),
  requireRescan: z.boolean().default(false),
});

export function resolveQrSettings(raw: unknown, questionCount: number): QrSettings {
  if (questionCount < 1 || questionCount > QR_MAX_QUESTIONS) throw new QrAttendanceError("validation_failed", "question_count");
  const s = parse(SettingsInput, raw);
  const perStudent = s.perStudent ?? questionCount;
  if (perStudent > questionCount) throw new QrAttendanceError("validation_failed", "per_student");
  if (s.minCorrect > perStudent) throw new QrAttendanceError("validation_failed", "min_correct");
  return {
    perStudent,
    durationSec: s.durationSec ?? Math.min(MAX_DURATION, Math.max(MIN_DURATION, DEFAULT_SEC_PER_QUESTION * perStudent)),
    intakeMin: s.intakeMin,
    minCorrect: s.minCorrect,
    requireRescan: s.requireRescan,
  };
}

const QuickInput = z.object({
  kind: z.enum(["single", "multi"]),
  prompt: z.string().trim().min(1).max(2_000),
  options: z
    .array(z.object({ label: z.string().trim().min(1).max(500), isCorrect: z.boolean() }))
    .min(2)
    .max(6),
});

/** Câu soạn ngay trên biểu mẫu mở phiên. */
export function buildQuickQuestion(raw: unknown): QrQuestion {
  const input = parse(QuickInput, raw);
  const type = input.kind === "single" ? "mcq" : "multi";
  const config = parse(configSchemaForType(type), {
    options: input.options.map((o, i) => ({ id: `o${i + 1}`, label: o.label, isCorrect: o.isCorrect })),
  });
  return { id: `quick-${randomUUID()}`, type, prompt: input.prompt, config, points: 1, bankQuestionId: null };
}

export function drawQuestionIds(questions: QrQuestion[], k: number, seed: string): string[] {
  return seededShuffle(
    questions.map((q) => q.id),
    seed,
  ).slice(0, k);
}

/** Bản gửi xuống điện thoại sinh viên: không có đáp án, thứ tự đáp án xáo theo lượt làm. */
export function toStudentQuestion(q: QrQuestion, attemptId: string): QrStudentQuestion {
  const config = toPublicQuestionConfig(q.type, q.config, `${attemptId}:${q.id}`);
  const options = q.type === "mcq" || q.type === "multi" ? (config.options as Array<{ id: string }>) : null;
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    points: q.points,
    config,
    ...(options
      ? {
          optionOrder: seededShuffle(
            options.map((o) => o.id),
            `${attemptId}:opt:${q.id}`,
          ),
        }
      : {}),
  };
}

function isCorrect(q: QrQuestion, answer: unknown): boolean {
  try {
    // Chấm theo thang 1 điểm: câu 0 điểm trong ngân hàng không được tự thành đúng khi bỏ trống.
    return gradeExamAnswer(q.type, q.config, answer, 1).autoScore === 1;
  } catch {
    return false; // câu trả lời sai hình dạng
  }
}

export function countCorrect(questions: QrQuestion[], ids: string[], answers: Record<string, unknown>): number {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return ids.filter((id) => {
    const q = byId.get(id);
    return !!q && isCorrect(q, answers[id]);
  }).length;
}
