import { prisma } from "@feedbackme/db";
import { bookFileKey, bookForCourse } from "@/lib/books";
import { resolveKey } from "@/lib/storage-serve";
import { familyOf, type Project } from "@/lib/contentProgress";
import { buildCourseBooks, COURSES, mergeSteps, overall, stepsFromBooks, stepsFromFlow, type FlowItem, type LessonRow } from "@/lib/courseMaterials";

type Raw = Omit<LessonRow, "has"> & LessonRow["has"];

/**
 * Mỗi bài của bốn giáo trình đang có gì, đếm thẳng trong database. Gộp ngay trong SQL vì nội dung bài rất dài,
 * kéo hết về web chỉ để biết «có ảnh hay không» thì trang mở chậm.
 */
export async function loadLessonRows(): Promise<LessonRow[]> {
  const rows = await prisma.$queryRaw<Raw[]>`
    SELECT c.slug AS "courseSlug", m.title AS "moduleTitle", m."orderIndex" AS "moduleOrder",
      l.id AS "lessonId", l.title AS "lessonTitle", l."orderIndex" AS "lessonOrder",
      COALESCE(bool_or(ci.type::text IN ('richtext', 'dialogue')), false) AS chu,
      COALESCE(bool_or(ci.type::text = 'vocab_list'), false) AS tu,
      COALESCE(bool_or(ci.payload::text ~ '<audio|lesson-media/audio|[aA]udioUrl": ?"[^"]'), false) AS am,
      COALESCE(bool_or(ci.type::text = 'exam_practice'), false)
        OR EXISTS (SELECT 1 FROM "Quiz" q WHERE q."lessonId" = l.id AND NOT q."isHidden") AS baitap,
      COALESCE(bool_or(ci.payload::text ~ '<img|lesson-media/images|(posterUrl|imageUrl)": ?"[^"]'), false) AS tranh,
      COALESCE(bool_or(ci.type::text = 'video' OR ci.payload::text ~ '<video|lesson-media/videos'), false) AS phim
    FROM "Course" c
    JOIN "Module" m ON m."courseId" = c.id AND NOT m."isHidden"
    JOIN "Lesson" l ON l."moduleId" = m.id AND NOT l."isHidden"
    LEFT JOIN "ContentItem" ci ON ci."lessonId" = l.id AND NOT ci."isHidden"
    WHERE c.status::text <> 'archived'
      AND c.slug ~ '^(english-idioms|vietnamese-idioms|hsk-[1-9]-(goc|quyen-[0-9]+)|tieng-anh-[0-9]+-tap-[0-9]+)$'
    GROUP BY c.slug, m.id, l.id`;
  return rows.map(({ chu, tu, am, baitap, tranh, phim, ...r }) => ({ ...r, has: { chu, tu, am, baitap, tranh, phim } }));
}

export type IdiomFlow = { flow: FlowItem[]; updated?: string };

/** Số đo của trang «từng thành ngữ» English Idioms (kịch bản, clip, thẻ…), dựng trên máy làm phim. Không có thì trả null. */
export async function loadIdiomFlow(): Promise<IdiomFlow | null> {
  try {
    const file = await resolveKey(bookFileKey("english-idioms-xem", "d/index.json"));
    if (!file) return null;
    const data = JSON.parse((await file.get()).toString("utf-8")) as { flow?: FlowItem[]; updated?: string };
    return data.flow?.length ? { flow: data.flow, updated: data.updated } : null;
  } catch {
    return null;
  }
}

export function summarizeCourses(rows: LessonRow[], idiomFlow: IdiomFlow | null, projects: Project[]) {
  return COURSES.map((def) => {
    const books = buildCourseBooks(def.key, rows);
    const flipbooks = new Set(books.flatMap((b) => bookForCourse(b.lessons[0]!.courseSlug) ?? [])).size;
    const fromFlow = def.key === "english-idioms" && idiomFlow ? stepsFromFlow(idiomFlow.flow) : null;
    const base = fromFlow ?? stepsFromBooks(books, flipbooks, def.plannedBooks);
    const pushed = projects.filter((p) => familyOf(p).id === def.key).flatMap((p) => p.steps ?? []);
    return { ...def, books, fromFlow: !!fromFlow, overall: overall(mergeSteps(base, pushed)) };
  });
}

export type CourseSummary = ReturnType<typeof summarizeCourses>[number];

export type Word = { term?: string; reading?: string; meaning?: string; example?: string; audioUrl?: string };

/** Từ/thành ngữ của từng bài trong một Book, để xem mỗi mục đã có nghĩa, ví dụ, tiếng đọc chưa. */
export async function loadWords(lessonIds: string[]): Promise<Map<string, Word[]>> {
  const items = await prisma.contentItem.findMany({
    where: { lessonId: { in: lessonIds }, type: "vocab_list", isHidden: false },
    select: { lessonId: true, payload: true },
    orderBy: { orderIndex: "asc" },
  });
  const out = new Map<string, Word[]>();
  for (const it of items) {
    const words = ((it.payload ?? {}) as { items?: Word[] }).items ?? [];
    out.set(it.lessonId, [...(out.get(it.lessonId) ?? []), ...words.filter((w) => w.term)]);
  }
  return out;
}
