import { z } from "zod";
import {
  LISTENING_BANDS,
  LISTENING_INFO_KINDS,
  LISTENING_OTHER_MAX,
  POST_ADJUSTMENTS,
  POST_DIFFICULTIES,
  POST_EFFECTIVE,
  POST_ERRORS,
  PRE_GOALS,
  PRE_STRATEGIES,
  type PostChecklist,
  type PreChecklist,
} from "@feedbackme/shared-types";

const Id = z.string().regex(/^[a-z0-9_-]{1,40}$/i);
const MediaUrl = z.string().max(500).regex(/^(\/api\/lesson-media\/|https:\/\/)/);

/** Một dòng của form: `before`/`after` là phần in sẵn quanh ô trống (vd "Alessandro", ".obrien21@email.com"). */
const FormRow = z.object({
  id: Id,
  label: z.string().trim().min(1).max(100),
  before: z.string().trim().max(100).optional(),
  after: z.string().trim().max(100).optional(),
  kind: z.enum(LISTENING_INFO_KINDS),
  /** Các cách viết được chấp nhận; cái đầu tiên là đáp án hiện ra. */
  answers: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  /**
   * Ô trả lời bằng ý: mỗi nhóm là một ý cần có, trong nhóm là các cách nói (dấu * ở cuối = phần đầu của từ, vd "clean*"). `answers[0]` là câu mẫu.
   * Máy không khớp thì KHÔNG báo sai: hiện câu mẫu để sinh viên tự so.
   */
  keywords: z.array(z.array(z.string().trim().min(1).max(60)).min(1).max(12)).min(1).max(8).optional(),
  /** Số nhóm tối thiểu phải có; vắng = mọi nhóm. */
  need: z.number().int().min(1).max(8).optional(),
}).refine((r) => !r.need || r.need <= (r.keywords?.length ?? 0), "need_exceeds_keywords");

const Dialogue = z.object({
  id: Id,
  title: z.string().trim().min(1).max(200),
  audioUrl: MediaUrl,
  form: z.array(FormRow).min(1).max(20),
  transcript: z.array(z.object({ speaker: z.string().trim().min(1).max(60), text: z.string().trim().min(1).max(2000) })).min(1).max(100),
  dictation: z.array(/** `accept`: cách viết khác cũng đúng, vd "nine thirty" cho "9:30". */ z.object({ id: Id, text: z.string().trim().min(1).max(300), accept: z.array(z.string().trim().min(1).max(300)).max(5).optional() })).min(1).max(20),
});

const uniqueIds = (list: Array<{ id: string }>) => new Set(list.map((x) => x.id)).size === list.length;

/** Payload của khối `listening_lesson`. Có đáp án và lời thoại: chỉ máy chủ đọc. */
export const ListeningLessonPayload = z
  .object({
    topic: z.string().trim().min(1).max(200),
    pre: z.object({
      imageUrl: MediaUrl.optional(),
      imageAlt: z.string().trim().max(300).optional(),
      keywords: z.array(z.object({ word: z.string().trim().min(1).max(80), meaning: z.string().trim().max(200).optional(), audioUrl: MediaUrl.optional() })).min(1).max(30),
      about: z.string().trim().min(1).max(500),
      questions: z.array(z.string().trim().min(1).max(300)).max(10),
    }),
    dialogues: z.array(Dialogue).min(1).max(12),
  })
  .strict()
  .refine((p) => uniqueIds(p.dialogues) && p.dialogues.every((d) => uniqueIds(d.form) && uniqueIds(d.dictation)), "duplicate_id");
export type ListeningLessonPayload = z.infer<typeof ListeningLessonPayload>;
export type ListeningDialogue = z.infer<typeof Dialogue>;

const codes = <T extends Record<string, string>>(o: T) => z.enum(Object.keys(o) as [string, ...string[]]) as unknown as z.ZodType<keyof T & string>;
const list = <T extends Record<string, string>>(o: T, max = 20) => z.array(codes(o)).max(max).transform((a) => [...new Set(a)]);
const Other = z.string().trim().max(LISTENING_OTHER_MAX).optional().transform((s) => s || undefined);

export const PreChecklistInput: z.ZodType<PreChecklist, z.ZodTypeDef, unknown> = z.object({
  sawTopic: z.boolean().default(false),
  activatedKnowledge: z.boolean().default(false),
  goals: list(PRE_GOALS).refine((a) => a.length > 0, "goals_required"),
  willSlowDown: z.boolean().default(false),
  prediction: codes(LISTENING_BANDS),
  strategies: list(PRE_STRATEGIES).refine((a) => a.length > 0, "strategies_required"),
});

export const PostChecklistInput: z.ZodType<PostChecklist, z.ZodTypeDef, unknown> = z
  .object({
    mainIdea: z.enum(["yes", "partly", "no"]),
    attitude: z.enum(["yes", "unclear"]),
    summary: z.enum(["yes", "no"]),
    goalReached: codes(LISTENING_BANDS),
    difficulties: list(POST_DIFFICULTIES).refine((a) => a.length >= 1 && a.length <= 2, "difficulties_1_2"),
    effective: list(POST_EFFECTIVE),
    effectiveOther: Other,
    errors: list(POST_ERRORS),
    noErrors: z.boolean().default(false),
    adjustments: list(POST_ADJUSTMENTS),
    adjustmentsOther: Other,
    progress: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
  })
  .refine((p) => p.effective.length > 0 || !!p.effectiveOther, "effective_required")
  .refine((p) => p.errors.length > 0 !== p.noErrors, "errors_or_none")
  .refine((p) => p.adjustments.length > 0 || !!p.adjustmentsOther, "adjustments_required");
