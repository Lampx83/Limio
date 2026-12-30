import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import {
  LISTENING_INFO_KINDS,
  LearningEventType,
  type ListeningAdviceBody,
  type ListeningEvidence,
  type ListeningFormEvidence,
  type ListeningInfoKind,
  type ListeningPreEvidence,
  type ListeningStrategyCode,
  type PostChecklist,
  type PreChecklist,
} from "@feedbackme/shared-types";
import type { DbClient } from "../../auth/tokens";
import { emitEvent } from "../../learning/events";
import { isUserEnrolled } from "../../learning/enroll";
import { canEditCourse } from "../authz";
import { ListeningLessonPayload, PostChecklistInput, PreChecklistInput, type ListeningDialogue } from "./schema";
import { gradeDictation, gradeField } from "./grade";

/**
 * Bài nghe ba giai đoạn (khối `listening_lesson`). Đáp án chỉ rời máy chủ khi bảng đã CHỐT: đúng hết, kiểm tra lần thứ hai, hoặc sinh viên bấm
 * "Xem đáp án". Lời thoại chỉ gửi khi sinh viên chủ động bấm xem (hoặc form đã chốt); xem trước khi kiểm tra form thì form đó không còn là
 * bằng chứng về sức nghe. Thiết kế: docs/superpowers/specs/2026-12-29-a2-listening-practice-design.md.
 */

export type ListeningErrorCode = "not_found" | "forbidden" | "validation_failed" | "pre_required" | "form_required" | "post_locked" | "sheet_closed";
export class ListeningError extends Error {
  constructor(public readonly code: ListeningErrorCode, public readonly details?: unknown) {
    super(code);
  }
}

/** Số lần được tạo lại gợi ý sau lần đầu. */
export const LISTENING_ADVICE_REGENERATIONS = 3;
const MAX_ANSWER = 300;
/** Lần kiểm tra thứ hai thì hiện đáp án. */
const CHECKS_TO_CLOSE = 2;

export type ListeningPart = "form" | "dictation";
interface Sheet {
  draft: Record<string, string>;
  checks: number;
  closed: boolean;
  /** Đúng/sai ở lần kiểm tra đầu tiên: bằng chứng cho gợi ý, không bao giờ bị ghi đè. */
  first?: Record<string, boolean>;
  last?: Record<string, boolean>;
  /** Ô trả lời bằng ý mà máy không so được: chờ sinh viên tự so với câu mẫu, hoặc đã tự kết luận. Đang chờ thì ô chưa có trong `first`. */
  judged?: Record<string, IdeaVerdict>;
}
export type IdeaVerdict = "pending" | "right" | "wrong";
interface Shadowing {
  method: "recorded" | "self_reported";
  audioKey?: string;
  mimeType?: string;
}
interface DialogueWork {
  form?: Sheet;
  dictation?: Sheet;
  shadowing?: Shadowing;
  transcriptOpened?: boolean;
  /** Đã thấy lời thoại hoặc đáp án chép câu TRƯỚC lần kiểm tra form đầu tiên: kết quả form không tính vào gợi ý và mô hình người học. */
  seenBeforeForm?: boolean;
}
export type ListeningWork = Record<string, DialogueWork>;
const EMPTY: Sheet = { draft: {}, checks: 0, closed: false };

interface Access {
  contentItemId: string;
  lessonId: string;
  courseId: string;
  payload: ListeningLessonPayload;
  /** Người sửa khoá làm thử: bài làm được lưu để xem trọn luồng nhưng không phát sự kiện, không tính là dữ liệu học. */
  role: "learner" | "staff";
}

export async function assertListeningAccess(userId: string, contentItemId: string, db: DbClient = prisma): Promise<Access> {
  const item = await db.contentItem.findUnique({
    where: { id: contentItemId },
    select: { id: true, type: true, isHidden: true, payload: true, lessonId: true, lesson: { select: { isHidden: true, module: { select: { courseId: true } } } } },
  });
  if (!item || item.type !== "listening_lesson") throw new ListeningError("not_found");
  const courseId = item.lesson.module.courseId;
  const enrolled = await isUserEnrolled(userId, courseId, db as PrismaClient);
  const staff = !enrolled && (await canEditCourse(userId, courseId, db));
  if (!enrolled && !staff) throw new ListeningError("forbidden");
  if (enrolled && (item.isHidden || item.lesson.isHidden)) throw new ListeningError("not_found");
  return { contentItemId, lessonId: item.lessonId, courseId, payload: ListeningLessonPayload.parse(item.payload), role: enrolled ? "learner" : "staff" };
}

const json = (v: unknown) => v as Prisma.InputJsonValue;

/** Khoá dòng bài làm trong giao dịch: bấm đúp hay lưu nháp cùng lúc với kiểm tra không ghi đè nhau. */
async function withProgress<T>(
  userId: string,
  a: Access,
  db: DbClient,
  fn: (tx: Prisma.TransactionClient, p: { id: string; work: ListeningWork; pre: PreChecklist | null; post: PostChecklist | null; postSubmittedAt: Date | null }) => Promise<T>,
): Promise<T> {
  await db.listeningProgress.createMany({
    data: [{ userId, contentItemId: a.contentItemId, courseId: a.courseId, lessonId: a.lessonId }],
    skipDuplicates: true,
  });
  return (db as PrismaClient).$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "ListeningProgress" WHERE "userId" = ${userId} AND "contentItemId" = ${a.contentItemId} FOR UPDATE`;
    const row = await tx.listeningProgress.findUniqueOrThrow({ where: { userId_contentItemId: { userId, contentItemId: a.contentItemId } } });
    return fn(tx, {
      id: row.id,
      work: (row.work ?? {}) as unknown as ListeningWork,
      pre: row.pre as unknown as PreChecklist | null,
      post: row.post as unknown as PostChecklist | null,
      postSubmittedAt: row.postSubmittedAt,
    });
  });
}

function dialogueOf(a: Access, dialogueId: string): ListeningDialogue {
  const d = a.payload.dialogues.find((x) => x.id === dialogueId);
  if (!d) throw new ListeningError("not_found");
  return d;
}

const partRows = (d: ListeningDialogue, part: ListeningPart): Array<{ id: string }> => (part === "form" ? d.form : d.dictation);

function cleanValues(d: ListeningDialogue, part: ListeningPart, values: unknown): Record<string, string> {
  if (typeof values !== "object" || values === null || Array.isArray(values)) throw new ListeningError("validation_failed");
  const out: Record<string, string> = {};
  for (const { id } of partRows(d, part)) {
    const v = (values as Record<string, unknown>)[id];
    if (typeof v === "string") out[id] = v.slice(0, MAX_ANSWER);
  }
  return out;
}

/** Nộp checklist Pre. Đã nộp rồi thì giữ bản đầu (phần nghe đã mở theo bản đó). */
export async function submitListeningPre(userId: string, contentItemId: string, raw: unknown, db: DbClient = prisma): Promise<void> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const parsed = PreChecklistInput.safeParse(raw);
  if (!parsed.success) throw new ListeningError("validation_failed", parsed.error.flatten());
  await withProgress(userId, a, db, async (tx, p) => {
    if (p.pre) return;
    await tx.listeningProgress.update({ where: { id: p.id }, data: { pre: json(parsed.data), preSubmittedAt: new Date() } });
    if (a.role === "learner") {
      await emitEvent(
        userId,
        LearningEventType.ListeningChecklistSubmitted,
        { contentItemId, lessonId: a.lessonId, progressId: p.id, kind: "pre", choices: { ...parsed.data }, resubmitted: false },
        { courseId: a.courseId, eventKey: `listening.pre:${p.id}` },
        tx,
      );
    }
  });
}

/** Lưu chữ đang gõ. Bảng đã chốt thì bỏ qua (tab cũ còn mở), không báo lỗi. */
export async function saveListeningDraft(userId: string, contentItemId: string, input: { dialogueId: string; part: ListeningPart; values: unknown }, db: DbClient = prisma): Promise<void> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const d = dialogueOf(a, input.dialogueId);
  const values = cleanValues(d, input.part, input.values);
  await withProgress(userId, a, db, async (tx, p) => {
    if (!p.pre) throw new ListeningError("pre_required");
    const work = p.work[d.id] ?? {};
    const sheet = work[input.part] ?? EMPTY;
    if (sheet.closed) return;
    p.work[d.id] = { ...work, [input.part]: { ...sheet, draft: { ...sheet.draft, ...values } } };
    await tx.listeningProgress.update({ where: { id: p.id }, data: { work: json(p.work) } });
  });
}

/**
 * Kiểm tra form hoặc dictation. `attempt` là số lần đã kiểm tra mà trình duyệt đang thấy: lệch với máy chủ (bấm đúp, tab cũ) thì không chấm thêm,
 * nên một cú bấm đúp không làm lộ đáp án. Trả kết quả từng ô khi đây là lần kiểm tra ĐẦU của form (cho mô hình người học).
 */
export async function checkListeningSheet(
  userId: string,
  contentItemId: string,
  input: { dialogueId: string; part: ListeningPart; values: unknown; attempt: number; reveal?: boolean },
  db: DbClient = prisma,
): Promise<{ firstResults: boolean[]; lessonId: string; role: Access["role"] }> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const d = dialogueOf(a, input.dialogueId);
  const { part } = input;
  const values = cleanValues(d, part, input.values);
  const firstResults = await withProgress(userId, a, db, async (tx, p) => {
    if (!p.pre) throw new ListeningError("pre_required");
    const work = p.work[d.id] ?? {};
    const sheet = work[part] ?? EMPTY;
    if (sheet.closed || input.attempt !== sheet.checks) return [];

    const draft = { ...sheet.draft, ...values };
    const result: Record<string, boolean> = {};
    const judged: Record<string, IdeaVerdict> = { ...sheet.judged };
    if (part === "form") {
      for (const row of d.form) {
        const text = draft[row.id] ?? "";
        result[row.id] = judged[row.id] === "right" || gradeField(text, row);
        if (!row.keywords) continue;
        // Đã thấy câu mẫu rồi mới viết lại cho đúng: coi như lần đầu nghe sai.
        if (result[row.id] && judged[row.id] === "pending") judged[row.id] = "wrong";
        else if (!result[row.id] && text.trim() && !judged[row.id]) judged[row.id] = "pending";
      }
    }
    else for (const s of d.dictation) result[s.id] = [s.text, ...(s.accept ?? [])].some((key) => gradeDictation(draft[s.id] ?? "", key));
    const correct = Object.values(result).filter(Boolean).length;
    const total = Object.keys(result).length;
    const checks = sheet.checks + 1;
    const closed = correct === total || checks >= CHECKS_TO_CLOSE || input.reveal === true;
    // Đáp án chép câu có cả tên riêng cần điền ở form.
    const seenBeforeForm = work.seenBeforeForm || (part === "dictation" && closed && !work.form?.checks);
    const first = { ...(sheet.first ?? result) };
    for (const [id, verdict] of Object.entries(judged)) {
      if (!sheet.first && verdict === "pending") delete first[id];
      else if (verdict === "wrong") first[id] ??= false;
    }
    p.work[d.id] = { ...work, [part]: { draft, checks, closed, first, last: result, ...(Object.keys(judged).length ? { judged } : {}) }, ...(seenBeforeForm ? { seenBeforeForm } : {}) };
    await tx.listeningProgress.update({ where: { id: p.id }, data: { work: json(p.work) } });

    if (a.role === "learner") {
      const wrongByKind: Record<string, number> = {};
      if (part === "form") for (const row of d.form) if (!result[row.id] && judged[row.id] !== "pending") wrongByKind[row.kind] = (wrongByKind[row.kind] ?? 0) + 1;
      await emitEvent(
        userId,
        LearningEventType.ListeningSheetChecked,
        { contentItemId, lessonId: a.lessonId, progressId: p.id, dialogueId: d.id, part, attempt: checks, revealed: input.reveal === true, correct, total, ...(part === "form" ? { wrongByKind, toJudge: Object.values(judged).filter((x) => x === "pending").length, seenBeforeForm: !!seenBeforeForm } : {}) },
        { courseId: a.courseId, eventKey: `listening.check:${p.id}:${d.id}:${part}:${checks}` },
        tx,
      );
    }
    return part === "form" && checks === 1 && !seenBeforeForm ? d.form.filter((r) => !judged[r.id]).map((r) => result[r.id]!) : [];
  });
  return { firstResults, lessonId: a.lessonId, role: a.role };
}

/**
 * Ô trả lời bằng ý mà máy không so được: sinh viên đọc câu mẫu rồi tự chọn. Kết luận dùng cho gợi ý, không đưa vào mô hình người học (tự báo).
 */
export async function judgeListeningAnswer(userId: string, contentItemId: string, input: { dialogueId: string; rowId: string; right: boolean }, db: DbClient = prisma): Promise<void> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const d = dialogueOf(a, input.dialogueId);
  await withProgress(userId, a, db, async (tx, p) => {
    const work = p.work[d.id] ?? {};
    const sheet = work.form;
    if (!sheet?.last || sheet.judged?.[input.rowId] !== "pending") return; // bấm đúp hoặc tab cũ
    const last = { ...sheet.last, [input.rowId]: input.right };
    const first = { ...sheet.first };
    first[input.rowId] ??= input.right;
    const verdict: IdeaVerdict = input.right ? "right" : "wrong";
    p.work[d.id] = { ...work, form: { ...sheet, first, last, judged: { ...sheet.judged, [input.rowId]: verdict }, closed: sheet.closed || d.form.every((r) => last[r.id]) } };
    await tx.listeningProgress.update({ where: { id: p.id }, data: { work: json(p.work) } });
    if (a.role === "learner") {
      await emitEvent(
        userId,
        LearningEventType.ListeningAnswerJudged,
        { contentItemId, lessonId: a.lessonId, progressId: p.id, dialogueId: d.id, rowId: input.rowId, right: input.right },
        { courseId: a.courseId, eventKey: `listening.judge:${p.id}:${d.id}:${input.rowId}` },
        tx,
      );
    }
  });
}

/** Sinh viên bấm "Xem lời thoại". */
export async function openListeningTranscript(userId: string, contentItemId: string, dialogueId: string, db: DbClient = prisma): Promise<void> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const d = dialogueOf(a, dialogueId);
  await withProgress(userId, a, db, async (tx, p) => {
    if (!p.pre) throw new ListeningError("pre_required");
    const work = p.work[d.id] ?? {};
    if (work.transcriptOpened) return;
    p.work[d.id] = { ...work, transcriptOpened: true, ...(work.form?.checks ? {} : { seenBeforeForm: true }) };
    await tx.listeningProgress.update({ where: { id: p.id }, data: { work: json(p.work) } });
  });
}

/** Ghi nhận shadowing: bản ghi mới thay bản cũ (trả khoá cũ để tầng web xoá tệp), hoặc "Tôi đã đọc theo" khi không có micro. */
export async function saveListeningShadowing(
  userId: string,
  contentItemId: string,
  dialogueId: string,
  recording: { audioKey: string; mimeType: string } | null,
  db: DbClient = prisma,
): Promise<{ previousAudioKey: string | null }> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const d = dialogueOf(a, dialogueId);
  return withProgress(userId, a, db, async (tx, p) => {
    if (!p.pre) throw new ListeningError("pre_required");
    const work = p.work[d.id] ?? {};
    const old = work.shadowing;
    // Đã có bản ghi thì "đã đọc theo" không được xoá mất nó.
    if (!recording && old) return { previousAudioKey: null };
    p.work[d.id] = { ...work, shadowing: recording ? { method: "recorded", ...recording } : { method: "self_reported" } };
    await tx.listeningProgress.update({ where: { id: p.id }, data: { work: json(p.work) } });
    if (a.role === "learner") {
      const method = recording ? "recorded" : "self_reported";
      await emitEvent(
        userId,
        LearningEventType.ListeningShadowingDone,
        { contentItemId, lessonId: a.lessonId, progressId: p.id, dialogueId, method },
        { courseId: a.courseId, eventKey: `listening.shadow:${p.id}:${dialogueId}:${method}` },
        tx,
      );
    }
    return { previousAudioKey: old?.audioKey ?? null };
  });
}

/** Kiểm trước khi đọc tệp ghi âm: đúng người, đã nộp Pre. Trả id bài làm để đặt tên khoá tệp. */
export async function getListeningRecordingContext(userId: string, contentItemId: string, dialogueId: string, db: DbClient = prisma): Promise<{ progressId: string }> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  dialogueOf(a, dialogueId);
  const row = await db.listeningProgress.findUnique({ where: { userId_contentItemId: { userId, contentItemId } }, select: { id: true, pre: true } });
  if (!row?.pre) throw new ListeningError("pre_required");
  return { progressId: row.id };
}

/** Bản ghi shadowing của chính người gọi; không có thì null. */
export async function getListeningRecording(userId: string, contentItemId: string, dialogueId: string, db: DbClient = prisma): Promise<{ progressId: string; audioKey: string; mimeType: string } | null> {
  const row = await db.listeningProgress.findUnique({ where: { userId_contentItemId: { userId, contentItemId } }, select: { id: true, work: true } });
  const s = row && (row.work as unknown as ListeningWork)[dialogueId]?.shadowing;
  return row && s?.audioKey ? { progressId: row.id, audioKey: s.audioKey, mimeType: s.mimeType ?? "audio/webm" } : null;
}

async function isPostLocked(userId: string, courseId: string, progressId: string, submittedAt: Date | null, db: DbClient): Promise<boolean> {
  if (!submittedAt) return false;
  return (await db.listeningProgress.count({ where: { userId, courseId, id: { not: progressId }, preSubmittedAt: { gt: submittedAt } } })) > 0;
}

/** Nộp hoặc sửa phiếu Post; khoá lại khi đã nộp Pre của bài sau. */
export async function submitListeningPost(userId: string, contentItemId: string, raw: unknown, db: DbClient = prisma): Promise<{ progressId: string }> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const parsed = PostChecklistInput.safeParse(raw);
  if (!parsed.success) throw new ListeningError("validation_failed", parsed.error.flatten());
  return withProgress(userId, a, db, async (tx, p) => {
    if (!p.pre) throw new ListeningError("pre_required");
    if (!Object.values(p.work).some((w) => (w.form?.checks ?? 0) > 0)) throw new ListeningError("form_required");
    if (await isPostLocked(userId, a.courseId, p.id, p.postSubmittedAt, tx)) throw new ListeningError("post_locked");
    if (p.post && JSON.stringify(PostChecklistInput.parse(p.post)) === JSON.stringify(parsed.data)) return { progressId: p.id };
    await tx.listeningProgress.update({ where: { id: p.id }, data: { post: json(parsed.data), postSubmittedAt: p.postSubmittedAt ?? new Date() } });
    if (a.role === "learner") {
      const { effectiveOther, adjustmentsOther, ...choices } = parsed.data;
      await emitEvent(
        userId,
        LearningEventType.ListeningChecklistSubmitted,
        { contentItemId, lessonId: a.lessonId, progressId: p.id, kind: "post", choices: { ...choices, hasEffectiveOther: !!effectiveOther, hasAdjustmentsOther: !!adjustmentsOther }, resubmitted: p.post !== null },
        { courseId: a.courseId },
        tx,
      );
    }
    return { progressId: p.id };
  });
}

/** Người sửa khoá xoá bài làm thử của chính mình. Trả khoá các bản ghi âm để tầng web xoá tệp. */
export async function resetListeningTrial(userId: string, contentItemId: string, db: DbClient = prisma): Promise<{ audioKeys: string[] }> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  if (a.role !== "staff") throw new ListeningError("forbidden");
  const row = await db.listeningProgress.findUnique({ where: { userId_contentItemId: { userId, contentItemId } } });
  if (!row) return { audioKeys: [] };
  await db.listeningProgress.delete({ where: { id: row.id } });
  return { audioKeys: listeningAudioKeys(row.work) };
}

/** Khoá tệp của mọi bản ghi shadowing trong một bài làm (dùng khi xoá bài làm hoặc xoá tài khoản). */
export function listeningAudioKeys(work: unknown): string[] {
  return Object.values((work ?? {}) as ListeningWork).flatMap((w) => (w.shadowing?.audioKey ? [w.shadowing.audioKey] : []));
}

export function listeningFormEvidence(payload: ListeningLessonPayload, work: ListeningWork): ListeningFormEvidence {
  const byKind: ListeningFormEvidence["byKind"] = {};
  let dialoguesChecked = 0;
  for (const d of payload.dialogues) {
    const first = work[d.id]?.form?.first;
    if (!first || work[d.id]?.seenBeforeForm) continue;
    dialoguesChecked++;
    for (const row of d.form) {
      if (first[row.id] === undefined) continue; // sinh viên chưa tự so với câu mẫu
      const cur = byKind[row.kind] ?? { wrong: 0, total: 0 };
      byKind[row.kind] = { wrong: cur.wrong + (first[row.id] ? 0 : 1), total: cur.total + 1 };
    }
  }
  return { dialoguesChecked, byKind };
}

/** Chuỗi so sánh kết quả form: khoá JSONB không giữ thứ tự nên không so thẳng JSON. */
export function formSignature(f: ListeningFormEvidence): string {
  return [f.dialoguesChecked, ...LISTENING_INFO_KINDS.map((k: ListeningInfoKind) => `${k}:${f.byKind[k]?.wrong ?? 0}/${f.byKind[k]?.total ?? 0}`)].join("|");
}

/** Các bài nghe trước trong cùng khoá đã có phiếu Post, gần nhất đứng đầu. */
function previousLessons(userId: string, courseId: string, contentItemId: string, before: Date | null, db: DbClient) {
  return db.listeningProgress.findMany({
    where: { userId, courseId, contentItemId: { not: contentItemId }, postSubmittedAt: before ? { lt: before } : { not: null } },
    orderBy: { postSubmittedAt: "desc" },
    take: 5,
    select: { post: true, work: true, contentItem: { select: { payload: true } }, advice: { orderBy: { createdAt: "desc" }, take: 1, select: { strategies: true, body: true } } },
  });
}

/** Bằng chứng cho lời nhắc sau Pre. Null khi chưa nộp Pre hoặc đã có lời nhắc. */
export async function getListeningPreEvidence(
  userId: string,
  contentItemId: string,
  db: DbClient = prisma,
): Promise<{ progressId: string; courseId: string; lessonId: string; role: Access["role"]; evidence: ListeningPreEvidence } | null> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const row = await db.listeningProgress.findUnique({ where: { userId_contentItemId: { userId, contentItemId } } });
  if (!row?.pre || row.preTip) return null;
  const [prev] = await previousLessons(userId, a.courseId, contentItemId, null, db);
  const payload = prev && ListeningLessonPayload.safeParse(prev.contentItem.payload);
  return {
    progressId: row.id,
    courseId: a.courseId,
    lessonId: a.lessonId,
    role: a.role,
    evidence: {
      pre: row.pre as unknown as PreChecklist,
      last: prev
        ? {
            form: payload?.success ? listeningFormEvidence(payload.data, prev.work as unknown as ListeningWork) : { dialoguesChecked: 0, byKind: {} },
            strategies: (prev.advice[0]?.strategies ?? []) as unknown as ListeningStrategyCode[],
            adjustments: (prev.post as unknown as PostChecklist | null)?.adjustments ?? [],
          }
        : null,
    },
  };
}

/** Mọi bằng chứng cho bộ quy tắc của core-feedback. Null khi chưa đủ hai phiếu. */
export async function getListeningEvidence(
  userId: string,
  contentItemId: string,
  db: DbClient = prisma,
): Promise<{ progressId: string; courseId: string; lessonId: string; role: Access["role"]; topic: string; evidence: ListeningEvidence } | null> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const row = await db.listeningProgress.findUnique({ where: { userId_contentItemId: { userId, contentItemId } } });
  if (!row?.pre || !row.post) return null;
  const previous = await previousLessons(userId, a.courseId, contentItemId, row.postSubmittedAt, db);
  return {
    progressId: row.id,
    courseId: a.courseId,
    lessonId: a.lessonId,
    role: a.role,
    topic: a.payload.topic,
    evidence: {
      pre: row.pre as unknown as PreChecklist,
      post: row.post as unknown as PostChecklist,
      form: listeningFormEvidence(a.payload, row.work as unknown as ListeningWork),
      recent: previous.map((p) => (p.advice[0]?.strategies ?? []) as unknown as ListeningStrategyCode[]),
    },
  };
}

export interface ListeningSheetView {
  checks: number;
  closed: boolean;
  values: Record<string, string>;
  first: Record<string, boolean> | null;
  last: Record<string, boolean> | null;
  /** Đáp án theo id ô, chỉ có khi bảng đã chốt. */
  keys: Record<string, string> | null;
  /** Ô trả lời bằng ý đã kiểm mà máy không so được: câu mẫu và kết luận của sinh viên. */
  judged: Record<string, { sample: string; verdict: IdeaVerdict }>;
}

export interface ListeningView {
  contentItemId: string;
  role: Access["role"];
  topic: string;
  intro: ListeningLessonPayload["pre"];
  pre: PreChecklist | null;
  /** Lời nhắc cho chính bài này, có ngay sau khi nộp Pre. */
  tip: ListeningAdviceBody | null;
  dialogues: Array<{
    id: string;
    title: string;
    audioUrl: string;
    /** `idea`: ô trả lời bằng ý của mình, không cần đúng từng chữ. */
    formRows: Array<{ id: string; label: string; before?: string; after?: string; idea?: true }>;
    form: ListeningSheetView;
    transcript: ListeningDialogue["transcript"] | null;
    shadowing: Shadowing["method"] | null;
    dictationIds: string[];
    dictation: ListeningSheetView;
  }>;
  post: PostChecklist | null;
  postOpen: boolean;
  postLocked: boolean;
  /** Bài nghe liền trước: điều sinh viên đã định và gợi ý đã nhận. Null ở bài đầu tiên. */
  previous: { topic: string; adjustments: PostChecklist["adjustments"]; adjustmentsOther?: string; advice: ListeningAdviceBody | null } | null;
  advice: ListeningAdviceBody | null;
  /** Kết quả form đã đổi sau khi có gợi ý. */
  adviceOutdated: boolean;
  adviceLeft: number;
  /** `excluded`: số hội thoại đã kiểm tra form nhưng không tính vì đã xem lời thoại trước. */
  formTotal: { correct: number; total: number; dialoguesChecked: number; excluded: number };
  steps: { done: number; total: number };
}

export function listeningSheetView(sheet: Sheet | undefined, keys: Array<[string, string]>): ListeningSheetView {
  const s = sheet ?? EMPTY;
  const byId = new Map(keys);
  const judged = Object.fromEntries(Object.entries(s.judged ?? {}).map(([id, verdict]) => [id, { sample: byId.get(id) ?? "", verdict }]));
  return { judged, checks: s.checks, closed: s.closed, values: s.draft, first: s.first ?? null, last: s.last ?? null, keys: s.closed ? Object.fromEntries(keys) : null };
}

/** Bản duy nhất của khối được gửi cho trình duyệt: không có đáp án của phần chưa chốt hay lời thoại chưa được bấm xem. */
export async function getListeningView(userId: string, contentItemId: string, db: DbClient = prisma): Promise<ListeningView> {
  const a = await assertListeningAccess(userId, contentItemId, db);
  const row = await db.listeningProgress.findUnique({
    where: { userId_contentItemId: { userId, contentItemId } },
    include: { advice: { orderBy: { createdAt: "desc" }, select: { body: true, generationContext: true } } },
  });
  const work = (row?.work ?? {}) as unknown as ListeningWork;
  const [prev] = await previousLessons(userId, a.courseId, contentItemId, row?.postSubmittedAt ?? null, db);
  const prevPost = prev?.post as unknown as PostChecklist | undefined;
  const form = listeningFormEvidence(a.payload, work);
  const kinds = Object.values(form.byKind);
  const checked = Object.values(work).filter((w) => (w.form?.checks ?? 0) > 0).length;
  const latest = row?.advice[0];
  const adviceForm = (latest?.generationContext as { form?: ListeningFormEvidence } | undefined)?.form;
  return {
    contentItemId,
    role: a.role,
    topic: a.payload.topic,
    intro: a.payload.pre,
    pre: (row?.pre ?? null) as unknown as PreChecklist | null,
    tip: (row?.preTip ?? null) as unknown as ListeningAdviceBody | null,
    dialogues: a.payload.dialogues.map((d) => {
      const w = work[d.id] ?? {};
      return {
        id: d.id,
        title: d.title,
        audioUrl: d.audioUrl,
        formRows: d.form.map(({ id, label, before, after, keywords }) => ({ id, label, ...(keywords ? { idea: true as const } : {}), ...(before ? { before } : {}), ...(after ? { after } : {}) })),
        form: listeningSheetView(w.form, d.form.map((r) => [r.id, r.answers[0]!])),
        transcript: w.form?.closed || w.transcriptOpened ? d.transcript : null,
        shadowing: w.shadowing?.method ?? null,
        dictationIds: d.dictation.map((s) => s.id),
        dictation: listeningSheetView(w.dictation, d.dictation.map((s) => [s.id, s.text])),
      };
    }),
    post: (row?.post ?? null) as unknown as PostChecklist | null,
    postOpen: checked > 0,
    postLocked: row ? await isPostLocked(userId, a.courseId, row.id, row.postSubmittedAt, db) : false,
    previous: prev
      ? {
          topic: String((prev.contentItem.payload as { topic?: string } | null)?.topic ?? ""),
          adjustments: prevPost?.adjustments ?? [],
          ...(prevPost?.adjustmentsOther ? { adjustmentsOther: prevPost.adjustmentsOther } : {}),
          advice: (prev.advice[0]?.strategies as unknown[] | undefined)?.length ? (prev.advice[0]!.body as unknown as ListeningAdviceBody) : null,
        }
      : null,
    advice: (latest?.body ?? null) as unknown as ListeningAdviceBody | null,
    adviceOutdated: !!adviceForm && formSignature(adviceForm) !== formSignature(form),
    adviceLeft: Math.max(0, 1 + LISTENING_ADVICE_REGENERATIONS - (row?.advice.length ?? 0)),
    formTotal: { correct: kinds.reduce((n, k) => n + k.total - k.wrong, 0), total: kinds.reduce((n, k) => n + k.total, 0), dialoguesChecked: form.dialoguesChecked, excluded: checked - form.dialoguesChecked },
    steps: listeningStepCount(a.payload, row),
  };
}

export function listeningStepCount(payload: ListeningLessonPayload, row: { pre: unknown; post: unknown; work: unknown } | null): { done: number; total: number } {
  const work = (row?.work ?? {}) as ListeningWork;
  const done = payload.dialogues.reduce((n, d) => n + (work[d.id]?.form?.closed ? 1 : 0) + (work[d.id]?.shadowing ? 1 : 0) + (work[d.id]?.dictation?.closed ? 1 : 0), (row?.pre ? 1 : 0) + (row?.post ? 1 : 0));
  return { done, total: 2 + payload.dialogues.length * 3 };
}

/** Điều kiện hoàn thành bài: Pre, Post, và form, shadowing, dictation của MỌI hội thoại. Bài không có khối này trả 0/0. */
export async function getListeningSteps(userId: string, contentItemIds: string[], db: DbClient = prisma): Promise<{ done: number; total: number }> {
  const sum = { done: 0, total: 0 };
  if (contentItemIds.length === 0) return sum;
  const items = await db.contentItem.findMany({
    where: { id: { in: contentItemIds }, type: "listening_lesson" },
    select: { payload: true, listeningProgress: { where: { userId }, select: { pre: true, post: true, work: true } } },
  });
  for (const it of items) {
    const s = listeningStepCount(ListeningLessonPayload.parse(it.payload), it.listeningProgress[0] ?? null);
    sum.done += s.done;
    sum.total += s.total;
  }
  return sum;
}
