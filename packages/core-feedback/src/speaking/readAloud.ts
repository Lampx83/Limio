import { randomUUID } from "node:crypto";
import { prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType, type VocabExampleReadAloudPayload } from "@feedbackme/shared-types";
import { PracticeFeedbackError } from "../practiceAnswer/analysis";
import { transcribePreviewVoice, type SttDeps } from "../practiceAnswer/feedback";
import type { AudioPayload } from "./feedback";

/**
 * Đọc to câu ví dụ của một thẻ từ rồi so TỪNG TỪ với chữ máy nghe được. Đây là «máy nghe ra từ nào», không phải chấm phát âm
 * từng âm vị. Bản ghi chỉ đi tới máy chuyển chữ rồi bỏ; sự kiện chỉ mang số, không mang chữ người học nói.
 */

export interface ReadAloudWord {
  word: string;
  heard: boolean;
}

export interface ReadAloudAlignment {
  words: ReadAloudWord[];
  matched: number;
  total: number;
}

const split = (s: string) => s.split(/[\s\-–—]+/).filter(Boolean);
const norm = (w: string) =>
  w
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}']/gu, "")
    .replace(/^'+|'+$/g, "");

/** Dãy con chung dài nhất giữa câu mẫu và lời nghe được: giữ thứ tự, từ chêm thêm không làm mất điểm. */
export function alignReadAloud(target: string, heard: string): ReadAloudAlignment {
  const shown = split(target).filter((w) => norm(w) !== "");
  const a = shown.map(norm);
  const b = split(heard).map(norm).filter(Boolean);
  // len[i][j] = độ dài dãy chung của a[i..] và b[j..]
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const hit = new Array<boolean>(a.length).fill(false);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      hit[i] = true;
      i++;
      j++;
    } else if (len[i + 1]![j]! >= len[i]![j + 1]!) i++;
    else j++;
  }
  return { words: shown.map((word, i) => ({ word, heard: hit[i]! })), matched: len[0]![0]!, total: a.length };
}

export interface ReadAloudResult extends ReadAloudAlignment {
  heard: string;
  durationSec: number;
}

/** Thứ tự: thẻ học viên thấy được → đang ghi danh còn hạn → ví và máy chuyển chữ (như mọi đường nói bằng mic) → so → sự kiện. */
export async function readAloudExample(
  args: { userId: string; contentItemId: string; itemId: string; audio: AudioPayload },
  deps: SttDeps,
  db: PrismaClient = prisma,
): Promise<ReadAloudResult> {
  const { userId, contentItemId, itemId, audio } = args;
  const block = await db.contentItem.findFirst({
    where: { id: contentItemId, type: "vocab_list", isHidden: false, lesson: { isHidden: false, isLocked: false, module: { isHidden: false, isLocked: false } } },
    select: { payload: true, lesson: { select: { module: { select: { courseId: true, course: { select: { language: true } } } } } } },
  });
  const items = (block?.payload as { items?: unknown } | null)?.items;
  const item = (Array.isArray(items) ? (items as Array<{ id?: unknown; example?: unknown }>) : []).find((i) => i?.id === itemId);
  const example = typeof item?.example === "string" ? item.example.trim() : "";
  if (!block || !example) throw new PracticeFeedbackError("not_found");
  const { courseId, course } = block.lesson.module;
  const enrollment = await db.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } }, select: { accessExpiresAt: true } });
  if (!enrollment || (enrollment.accessExpiresAt && enrollment.accessExpiresAt <= new Date())) throw new PracticeFeedbackError("forbidden");

  const out = await transcribePreviewVoice({ userId, language: course.language, audio, allowShort: true }, deps, db);
  const alignment = alignReadAloud(example, out.text);
  const payload: VocabExampleReadAloudPayload = {
    courseId, contentItemId, itemId, matched: alignment.matched, total: alignment.total, durationSec: Math.round(out.durationSec),
  };
  await db.learningEvent.create({
    data: {
      userId, courseId,
      eventType: LearningEventType.VocabExampleReadAloud,
      eventKey: `vocab.example.read_aloud:${userId}:${randomUUID()}`,
      payload: { ...payload },
    },
  });
  return { ...alignment, heard: out.text, durationSec: out.durationSec };
}
