import { prisma, type PrismaClient } from "@feedbackme/db";
import type { ListeningAdviceBody, ListeningFormEvidence, ListeningInfoKind, PostChecklist, PreChecklist } from "@feedbackme/shared-types";
import { viewableSections } from "../attendanceOverview";
import { placementResultsFor, type PlacementResult } from "../placement/service";
import { ListeningLessonPayload } from "./schema";
import { ListeningError, listeningFormEvidence, listeningStepCount, type IdeaVerdict, type ListeningWork } from "./service";

/**
 * Kết quả luyện nghe cho người dạy. Chỉ đọc. Quyền theo lớp như trang tổng hợp điểm danh: người quản khoá thấy mọi lớp, giảng viên chỉ dạy thấy
 * lớp được xếp. Bản ghi shadowing KHÔNG có ở đây: màn hình sinh viên nói chỉ chính em nghe được, nên người dạy chỉ biết đã ghi âm hay chưa.
 */
const COUNTED = ["active", "completed"] as const;
type Kinds = ListeningFormEvidence["byKind"];

export interface ListeningCell {
  state: "none" | "doing" | "done";
  steps: { done: number; total: number };
  /** Ô form đúng ở lần kiểm tra ĐẦU TIÊN, không tính hội thoại đã xem lời thoại trước. */
  first: { correct: number; total: number };
}
export interface ListeningOverview {
  courseId: string;
  courseTitle: string;
  sections: Array<{ id: string; label: string }>;
  selected: string | null;
  lessons: Array<{ contentItemId: string; title: string }>;
  rows: Array<{ userId: string; displayName: string; email: string; cells: ListeningCell[]; finished: number; first: { correct: number; total: number }; weakest: ListeningInfoKind | null; lastAt: string | null; placement: PlacementResult | null }>;
  /** Khoá có bài kiểm tra đầu vào. */
  hasPlacement: boolean;
}

async function listeningItems(courseId: string, db: PrismaClient) {
  const items = await db.contentItem.findMany({
    where: { type: "listening_lesson", lesson: { module: { courseId } } },
    orderBy: [{ lesson: { module: { orderIndex: "asc" } } }, { lesson: { orderIndex: "asc" } }, { orderIndex: "asc" }],
    select: { id: true, isHidden: true, payload: true, lesson: { select: { title: true, isHidden: true } } },
  });
  return items.map((i) => ({ id: i.id, title: i.lesson.title, hidden: i.isHidden || i.lesson.isHidden, payload: ListeningLessonPayload.parse(i.payload) }));
}

const sumFirst = (k: Kinds) => Object.values(k).reduce((n, x) => ({ correct: n.correct + x.total - x.wrong, total: n.total + x.total }), { correct: 0, total: 0 });
function addKinds(into: Kinds, from: Kinds): void {
  for (const [kind, x] of Object.entries(from) as Array<[ListeningInfoKind, { wrong: number; total: number }]>) {
    const cur = into[kind] ?? { wrong: 0, total: 0 };
    into[kind] = { wrong: cur.wrong + x.wrong, total: cur.total + x.total };
  }
}
/** Loại sai nhiều nhất, cùng ngưỡng với bộ quy tắc gợi ý: từ 2 ô và từ 40%. */
function weakestKind(k: Kinds): ListeningInfoKind | null {
  const weak = (Object.entries(k) as Array<[ListeningInfoKind, { wrong: number; total: number }]>).filter(([, x]) => x.wrong >= 2 && x.wrong / x.total >= 0.4);
  return weak.sort((a, b) => b[1].wrong / b[1].total - a[1].wrong / a[1].total)[0]?.[0] ?? null;
}

type ProgressRow = { pre: unknown; post: unknown; work: unknown };
function cellOf(payload: ListeningLessonPayload, row: ProgressRow | undefined): { cell: ListeningCell; kinds: Kinds } {
  const steps = listeningStepCount(payload, row ?? null);
  const kinds = row ? listeningFormEvidence(payload, row.work as ListeningWork).byKind : {};
  return { cell: { state: !row?.pre ? "none" : steps.done === steps.total ? "done" : "doing", steps, first: sumFirst(kinds) }, kinds };
}

export async function getListeningOverview(actorUserId: string, courseId: string, rawSection?: string, db: PrismaClient = prisma): Promise<ListeningOverview> {
  const { courseTitle, sections } = await viewableSections(actorUserId, courseId, db);
  if (rawSection && !sections.some((s) => s.id === rawSection)) throw new ListeningError("not_found");
  const selected = rawSection ?? sections[0]?.id ?? null;
  const [items, enrolled] = await Promise.all([
    listeningItems(courseId, db),
    selected
      ? db.enrollment.findMany({ where: { courseId, sectionId: selected, status: { in: [...COUNTED] } }, select: { user: { select: { id: true, displayName: true, email: true } } } })
      : [],
  ]);
  const progress = await db.listeningProgress.findMany({
    where: { contentItemId: { in: items.map((i) => i.id) }, userId: { in: enrolled.map((e) => e.user.id) } },
    select: { userId: true, contentItemId: true, pre: true, post: true, work: true, updatedAt: true },
  });
  const placements = await placementResultsFor(courseId, enrolled.map((e) => e.user.id), db);
  const of = new Map(progress.map((p) => [`${p.userId}:${p.contentItemId}`, p]));
  // Bài đang ẩn chỉ hiện khi đã có người làm.
  const shown = items.filter((i) => !i.hidden || progress.some((p) => p.contentItemId === i.id));
  return {
    courseId,
    courseTitle,
    sections,
    selected,
    hasPlacement: placements !== null,
    lessons: shown.map((i) => ({ contentItemId: i.id, title: i.title })),
    rows: enrolled
      .map(({ user }) => {
        const kinds: Kinds = {};
        const cells = shown.map((i) => {
          const r = cellOf(i.payload, of.get(`${user.id}:${i.id}`));
          addKinds(kinds, r.kinds);
          return r.cell;
        });
        const last = progress.filter((p) => p.userId === user.id && p.pre).map((p) => p.updatedAt.toISOString()).sort().at(-1);
        return { userId: user.id, displayName: user.displayName, email: user.email, cells, finished: cells.filter((c) => c.state === "done").length, first: sumFirst(kinds), weakest: weakestKind(kinds), lastAt: last ?? null, placement: placements?.get(user.id) ?? null };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "vi")),
  };
}

export interface ListeningAnswerRow {
  id: string;
  label: string;
  given: string;
  key: string;
  /** Null: chưa kiểm tra, hoặc đang chờ sinh viên tự so với câu mẫu. */
  first: boolean | null;
  last: boolean | null;
  judged: IdeaVerdict | null;
}
export interface ListeningStudentLesson {
  contentItemId: string;
  title: string;
  cell: ListeningCell;
  pre: PreChecklist | null;
  tip: ListeningAdviceBody | null;
  post: PostChecklist | null;
  advice: ListeningAdviceBody | null;
  dialogues: Array<{ id: string; title: string; form: ListeningAnswerRow[]; formChecks: number; dictation: ListeningAnswerRow[]; dictationChecks: number; shadowing: "recorded" | "self_reported" | null; seenBeforeForm: boolean }>;
}
export interface ListeningStudentReport {
  courseId: string;
  courseTitle: string;
  sectionId: string;
  student: { userId: string; displayName: string; email: string };
  first: { correct: number; total: number };
  byKind: Kinds;
  placement: PlacementResult | null;
  lessons: ListeningStudentLesson[];
}

export async function getListeningStudentReport(actorUserId: string, courseId: string, studentUserId: string, db: PrismaClient = prisma): Promise<ListeningStudentReport> {
  const { courseTitle, sections } = await viewableSections(actorUserId, courseId, db);
  const enrollment = await db.enrollment.findFirst({
    where: { courseId, userId: studentUserId, sectionId: { in: sections.map((s) => s.id) }, status: { in: [...COUNTED] } },
    select: { sectionId: true, user: { select: { id: true, displayName: true, email: true } } },
  });
  if (!enrollment) throw new ListeningError("not_found");
  const items = await listeningItems(courseId, db);
  const progress = await db.listeningProgress.findMany({
    where: { userId: studentUserId, contentItemId: { in: items.map((i) => i.id) } },
    include: { advice: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true } } },
  });
  const byKind: Kinds = {};
  const lessons = items.flatMap((i): ListeningStudentLesson[] => {
    const row = progress.find((p) => p.contentItemId === i.id);
    if (i.hidden && !row) return [];
    const { cell, kinds } = cellOf(i.payload, row);
    addKinds(byKind, kinds);
    const work = (row?.work ?? {}) as unknown as ListeningWork;
    return [{
      contentItemId: i.id,
      title: i.title,
      cell,
      pre: (row?.pre ?? null) as unknown as PreChecklist | null,
      tip: (row?.preTip ?? null) as unknown as ListeningAdviceBody | null,
      post: (row?.post ?? null) as unknown as PostChecklist | null,
      advice: (row?.advice[0]?.body ?? null) as unknown as ListeningAdviceBody | null,
      dialogues: i.payload.dialogues.map((d) => {
        const w = work[d.id] ?? {};
        const rows = (sheet: typeof w.form, list: Array<{ id: string; label: string; key: string }>): ListeningAnswerRow[] =>
          list.map((r) => ({
            ...r,
            // Chữ đang gõ dở mà chưa kiểm tra thì chưa phải bài làm.
            given: sheet?.checks ? (sheet.draft[r.id] ?? "") : "",
            first: sheet?.first?.[r.id] ?? null,
            last: sheet?.judged?.[r.id] === "pending" ? null : (sheet?.last?.[r.id] ?? null),
            judged: sheet?.judged?.[r.id] ?? null,
          }));
        return {
          id: d.id,
          title: d.title,
          form: rows(w.form, d.form.map((r) => ({ id: r.id, label: r.label, key: r.answers[0]! }))),
          formChecks: w.form?.checks ?? 0,
          dictation: rows(w.dictation, d.dictation.map((q, n) => ({ id: q.id, label: `Câu ${n + 1}`, key: q.text }))),
          dictationChecks: w.dictation?.checks ?? 0,
          shadowing: w.shadowing?.method ?? null,
          seenBeforeForm: !!w.seenBeforeForm,
        };
      }),
    }];
  });
  return { courseId, courseTitle, sectionId: enrollment.sectionId!, student: { userId: enrollment.user.id, displayName: enrollment.user.displayName, email: enrollment.user.email }, first: sumFirst(byKind), byKind, placement: (await placementResultsFor(courseId, [studentUserId], db))?.get(studentUserId) ?? null, lessons };
}
