import { prisma } from "@feedbackme/db";
import { bookFileKey, bookForCourse } from "@/lib/books";
import { resolveKey } from "@/lib/storage-serve";
import { familyOf, type Project } from "@/lib/contentProgress";
import { buildCourseBooks, buildSteps, liveStates, overall, stepViews, STALE_MS, type FlowItem, type LessonRow } from "@/lib/courseMaterials";
import { mergeProfiles, type Profile } from "@/lib/courseProfiles";
import { type ItemWord, withBodyPictures } from "@/lib/itemCoverage";

/** Giáo trình có sẵn trong mã, cộng các giáo trình khai thêm trong database. */
export async function loadProfiles(): Promise<Profile[]> {
  try {
    return mergeProfiles(await prisma.siteSetting.findMany({ where: { key: { startsWith: "course-materials:" } }, select: { key: true, value: true } }));
  } catch {
    return mergeProfiles([]);
  }
}

type Raw = Omit<LessonRow, "has"> & LessonRow["has"];

/**
 * Mỗi bài của các giáo trình đang có gì, đếm thẳng trong database. Gộp ngay trong SQL vì nội dung bài rất dài,
 * kéo hết về web chỉ để biết «có ảnh hay không» thì trang mở chậm.
 */
export async function loadLessonRows(profiles: Profile[]): Promise<LessonRow[]> {
  const patterns = profiles.map((p) => new RegExp(p.courses));
  const courses = await prisma.course.findMany({ select: { id: true, slug: true } });
  const ids = courses.filter((c) => patterns.some((re) => re.test(c.slug))).map((c) => c.id);
  if (!ids.length) return [];
  const rows = await prisma.$queryRaw<Raw[]>`
    SELECT c.slug AS "courseSlug", c.title AS "courseTitle", m.title AS "moduleTitle", m."orderIndex" AS "moduleOrder",
      l.id AS "lessonId", l.title AS "lessonTitle", l."orderIndex" AS "lessonOrder",
      COALESCE(bool_or(ci.type::text IN ('richtext', 'dialogue')), false) AS chu,
      COALESCE(bool_or(ci.type::text = 'vocab_list'), false) AS tu,
      COALESCE(bool_or(ci.payload::text ~ '<audio|lesson-media/audio|[aA]udioUrl": ?"[^"]'), false) AS am,
      COALESCE(bool_or(ci.type::text = 'exam_practice'), false)
        OR EXISTS (SELECT 1 FROM "Quiz" q WHERE q."lessonId" = l.id AND NOT q."isHidden") AS baitap,
      COALESCE(bool_or(ci.payload::text ~ '<img|lesson-media/images|(posterUrl|imageUrl)": ?"[^"]'), false) AS tranh,
      COALESCE(bool_or(ci.type::text = 'video' OR ci.payload::text ~ '<video|lesson-media/videos'), false) AS phim,
      COALESCE(bool_or(ci.type::text = 'exam_practice'), false) AS dethi,
      COALESCE(bool_or(ci.payload::text ~ 'data-ipa|"(ipa|reading|pinyin|phonetic)": ?"[^"]'), false) AS phienam,
      COALESCE(bool_or(ci.payload::text ~ 'data-nguon-goc'), false) AS nguongoc
    FROM "Course" c
    JOIN "Module" m ON m."courseId" = c.id AND NOT m."isHidden"
    JOIN "Lesson" l ON l."moduleId" = m.id AND NOT l."isHidden"
    LEFT JOIN "ContentItem" ci ON ci."lessonId" = l.id AND NOT ci."isHidden"
    WHERE c.id = ANY(${ids}) AND c.status::text <> 'archived'
    GROUP BY c.id, m.id, l.id`;
  return rows.map(({ chu, tu, am, baitap, tranh, phim, dethi, phienam, nguongoc, ...r }) => ({ ...r, has: { chu, tu, am, baitap, tranh, phim, dethi, phienam, nguongoc } }));
}

/** Số đo chi tiết do trang «từng mục» của giáo trình dựng sẵn (`d/index.json`). Không có thì trả null. */
async function loadFlow(book: string): Promise<FlowItem[] | null> {
  try {
    const file = await resolveKey(bookFileKey(book, "d/index.json"));
    if (!file) return null;
    const data = JSON.parse((await file.get()).toString("utf-8")) as { flow?: FlowItem[] };
    return data.flow?.length ? data.flow : null;
  } catch {
    return null;
  }
}

export async function loadFlows(profiles: Profile[]): Promise<Map<string, FlowItem[]>> {
  const out = new Map<string, FlowItem[]>();
  for (const p of profiles) {
    const flow = p.flow ? await loadFlow(p.flow) : null;
    if (flow) out.set(p.key, flow);
  }
  return out;
}

/** Dự án máy báo thuộc giáo trình nào: máy khai `course`, không khai thì đoán theo tên. */
export const courseOfProject = (p: Project) => p.course ?? familyOf(p).id;

export function summarizeCourses(profiles: Profile[], rows: LessonRow[], flows: Map<string, FlowItem[]>, projects: Project[], now: number) {
  return profiles.map((profile) => {
    const books = buildCourseBooks(profile, rows);
    const flipbooks = new Set(books.flatMap((b) => bookForCourse(b.lessons[0]!.courseSlug) ?? [])).size;
    const reports = projects.filter((p) => courseOfProject(p) === profile.key);
    const steps = buildSteps(profile, { books, flipbooks, flow: flows.get(profile.key), reports });
    const reporting = reports.filter((r) => r.workers?.length);
    return {
      profile,
      key: profile.key,
      title: profile.title,
      books,
      steps: stepViews(steps, liveStates(profile, reports, now)),
      overall: overall(steps),
      /** lần gần nhất một máy của giáo trình báo đang làm gì; null = không máy nào báo */
      machineAt: reporting.map((r) => r.updatedAt).sort().at(-1) ?? null,
      machineStale: reporting.length > 0 && reporting.every((r) => now - new Date(r.updatedAt).getTime() >= STALE_MS),
    };
  });
}

export type CourseSummary = ReturnType<typeof summarizeCourses>[number];

export type Word = ItemWord;

/** Từ/thành ngữ của từng bài trong một Book, để xem mỗi mục đã có nghĩa, ví dụ, tiếng đọc chưa. */
export async function loadWords(lessonIds: string[]): Promise<Map<string, Word[]>> {
  const items = await prisma.contentItem.findMany({
    where: { lessonId: { in: lessonIds }, type: { in: ["vocab_list", "richtext"] }, isHidden: false },
    select: { lessonId: true, type: true, payload: true },
    orderBy: { orderIndex: "asc" },
  });
  const out = new Map<string, Word[]>();
  const bodies = new Map<string, string[]>();
  for (const it of items) {
    const payload = (it.payload ?? {}) as { items?: Word[]; html?: string };
    if (it.type === "richtext") bodies.set(it.lessonId, [...(bodies.get(it.lessonId) ?? []), payload.html ?? ""]);
    else out.set(it.lessonId, [...(out.get(it.lessonId) ?? []), ...(payload.items ?? []).filter((w) => w.term)]);
  }
  for (const [lessonId, words] of out) out.set(lessonId, withBodyPictures(words, bodies.get(lessonId) ?? []));
  return out;
}


/** Một bài có những loại nội dung chung nào (bài đọc, hội thoại, video, bài tập) — dùng chung cho mọi từ của bài. */
export async function loadLessonParts(lessonId: string): Promise<{ type: string; count: number }[]> {
  const [items, quizzes] = await Promise.all([
    prisma.contentItem.groupBy({ by: ["type"], where: { lessonId, isHidden: false }, _count: { _all: true } }),
    prisma.quiz.count({ where: { lessonId, isHidden: false } }),
  ]);
  const out = items.map((i) => ({ type: String(i.type), count: i._count._all }));
  if (quizzes) out.push({ type: "quiz", count: quizzes });
  return out;
}
