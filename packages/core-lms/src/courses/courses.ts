import { z } from "zod";
import { Prisma, prisma, type PrismaClient } from "@feedbackme/db";
import { COURSE_COVER_PATH_PREFIX, LIBRARY_TEXT_MAX, RoleName } from "@feedbackme/shared-types";
import { logAudit } from "../auth/audit";
import { isAdmin } from "../auth/roles";
import { uniqueCourseSlug } from "./slug";
import { assertCanEditCourse, assertIsOwner, CourseAuthzError } from "./authz";
import { attachLessonActivity } from "./lessonActivity";
import { copyOwnedPracticeExam } from "./practiceBlock";
import { cloneCourseSessionPlan } from "./courseSessionPlan";
import {
  backfillCourseTags,
  ensureLessonTag,
  ensureQuestionTag,
  isAutoLessonSkillCode,
} from "./autoTags";

/**
 * `coverUrl` hợp lệ: ảnh đã tải lên (đường dẫn nội bộ, một cấp, ký tự an toàn) hoặc URL http(s) tuyệt đối (khoá cũ nhập tay).
 * Không nhận scheme khác (javascript:, data:, ftp:) và không nhận thoát thư mục.
 */
export function isAllowedCoverUrl(v: string): boolean {
  if (v.startsWith(COURSE_COVER_PATH_PREFIX)) return /^[A-Za-z0-9._-]+$/.test(v.slice(COURSE_COVER_PATH_PREFIX.length)) && !v.includes("..");
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const coverUrlField = z.string().max(500).refine(isAllowedCoverUrl, "coverUrl không hợp lệ");

/** Thông tin sách (nhà xuất bản, tác giả, lần xuất bản): cắt khoảng trắng, rỗng = xoá (null), tối đa LIBRARY_TEXT_MAX ký tự. */
const bookTextField = z
  .string()
  .trim()
  .max(LIBRARY_TEXT_MAX)
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

export const CreateCourseInput = z.object({
  title: z.string().min(1).max(200).trim(),
  description: z.string().min(1).max(20_000).trim(),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/)
    .optional(),
  language: z.string().min(2).max(10).optional(),
  level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  category: z.string().max(80).optional(),
  coverUrl: coverUrlField.optional(),
  personalizationEnabled: z.boolean().optional(),
  languageMode: z.boolean().optional(),
  enrollMode: z.enum(["open", "invite_only"]).optional(),
});

export const UpdateCourseInput = z.object({
  title: z.string().min(1).max(200).trim().optional(),
  description: z.string().min(1).max(20_000).trim().optional(),
  language: z.string().min(2).max(10).optional(),
  level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  category: z.string().max(80).optional().nullable(),
  coverUrl: coverUrlField.optional().nullable(),
  publisher: bookTextField,
  authors: bookTextField,
  edition: bookTextField,
  priceCents: z.number().int().min(0).optional().nullable(),
  /** Giá gốc hiển thị gạch ngang (xem schema.prisma). Phải lớn hơn giá bán khi khoá có giá phẳng. */
  originalPriceCents: z.number().int().min(0).optional().nullable(),
  currency: z.enum(["VND", "USD"]).optional(),
  personalizationEnabled: z.boolean().optional(),
  languageMode: z.boolean().optional(),
  publicAccess: z.boolean().optional(),
  enrollMode: z.enum(["open", "invite_only"]).optional(),
});

// Course flags whose flips are worth an audit trail — both change who can see
// what, so "when did this become public / personalized, and who did it" must be
// answerable after the fact.
const AUDITED_FLAGS = {
  personalizationEnabled: "course.personalization.toggled",
  languageMode: "course.language_mode.toggled",
  publicAccess: "course.public_access.toggled",
} as const;
type AuditedFlag = keyof typeof AUDITED_FLAGS;

export class CourseError extends Error {
  constructor(
    public readonly code:
      | "validation_failed"
      | "not_found"
      | "lessons_missing_skills"
      | "invalid_status_transition"
      | "has_enrollments"
      | "title_mismatch"
      | "cannot_remove_owner"
      | "instructor_not_found"
      | "handover_target_invalid"
      | "invalid_email"
      | "invalid_role"
      | "cannot_change_owner_role"
      | "section_not_found"
      | "section_name_taken"
      | "section_has_enrollments"
      | "researcher_only"
      | "study_locked"
      | "study_section_variant_locked"
      | "sample_requires_public"
      | "learner_sample_requires_open_free"
      | "language_mode_requires_personalization",
    public readonly details?: unknown,
  ) {
    super(code);
  }
}

/**
 * Create a course owned by `actorUserId`.
 * Side effects:
 *   - CourseInstructor row (role=owner)
 *   - If actor not yet platform-instructor, auto-grant instructor role + audit
 *   - Audit log "course.created"
 */
export async function createCourse(
  actorUserId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<{ courseId: string; slug: string }> {
  // Instructor status is admin-granted, not self-serve — creating a course no
  // longer auto-promotes the caller (removed below). The actual "must already
  // be instructor" gate lives at the HTTP boundary (POST /api/courses) and in
  // instructor/layout.tsx, not here — this function is also the common test
  // fixture for "give me a course" across the suite, and requiring every one
  // of those callers to pre-grant a role first is out of scope for this fix.
  const parsed = CreateCourseInput.safeParse(rawInput);
  if (!parsed.success) throw new CourseError("validation_failed", parsed.error.flatten());

  const slug = await uniqueCourseSlug(parsed.data.slug ?? parsed.data.title, db);

  // LANG G3 — bất biến languageMode ⇒ personalizationEnabled (xem updateCourse).
  const personalizationEnabled = parsed.data.personalizationEnabled ?? true;
  if (parsed.data.languageMode && !personalizationEnabled) {
    throw new CourseError("language_mode_requires_personalization");
  }

  return db.$transaction(async (tx) => {
    const course = await tx.course.create({
      data: {
        slug,
        title: parsed.data.title,
        description: parsed.data.description,
        language: parsed.data.language ?? "vi",
        level: parsed.data.level ?? "beginner",
        category: parsed.data.category ?? null,
        coverUrl: parsed.data.coverUrl ?? null,
        personalizationEnabled,
        languageMode: parsed.data.languageMode ?? false,
        enrollMode: parsed.data.enrollMode ?? "open",
        status: "draft",
        version: 1,
      },
    });
    await tx.courseInstructor.create({
      data: { courseId: course.id, userId: actorUserId, role: "owner" },
    });

    await logAudit(
      {
        action: "course.created",
        actorUserId,
        payload: { courseId: course.id, slug: course.slug, title: course.title },
      },
      tx,
    );

    return { courseId: course.id, slug: course.slug };
  });
}

export async function updateCourse(
  actorUserId: string,
  courseId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<void> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const parsed = UpdateCourseInput.safeParse(rawInput);
  if (!parsed.success) throw new CourseError("validation_failed", parsed.error.flatten());
  const data = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(data).length === 0) return;

  const touched = (Object.keys(AUDITED_FLAGS) as AuditedFlag[]).filter((f) => f in data);
  const changes: Array<{ action: string; from: boolean; to: boolean }> = [];
  if (touched.length > 0) {
    const cur = await db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { personalizationEnabled: true, languageMode: true, publicAccess: true },
    });
    // LANG G3 — chế độ ngoại ngữ cần cá nhân hoá: nhãn kỹ năng chỉ đi vào Skill khi
    // cá nhân hoá bật, nên hồ sơ 4 kỹ năng không có dữ liệu để gộp nếu thiếu nó. Ép ở
    // đây (không chỉ ở form) để không đường nào khác tạo ra tổ hợp đó, theo cả hai
    // chiều: bật chế độ ngoại ngữ khi cá nhân hoá tắt, hoặc tắt cá nhân hoá khi đang
    // ở chế độ ngoại ngữ.
    const nextPersonalization = (data.personalizationEnabled as boolean | undefined) ?? cur.personalizationEnabled;
    const nextLanguageMode = (data.languageMode as boolean | undefined) ?? cur.languageMode;
    if (nextLanguageMode && !nextPersonalization) {
      throw new CourseError("language_mode_requires_personalization");
    }
    for (const flag of touched) {
      const to = data[flag] as boolean;
      // Only a real flip is audited — re-saving the form unchanged is not an event.
      if (cur[flag] !== to) changes.push({ action: AUDITED_FLAGS[flag], from: cur[flag], to });
    }
  }
  // Bất biến: "Chỉ vào bằng link mời lớp" và thu phí không đi cùng nhau.
  // Link mời không có nơi nào để trả tiền (không UI nhập mã kích hoạt, trang
  // /enroll/[code] không xử lý lỗi đòi thanh toán) — khoá invite_only mà vẫn
  // giữ giá là sinh mã xong không ai có chỗ dùng. Ép ở đây, không chỉ ở
  // CourseMetaForm, để không đường nào khác (kể cả gọi API thẳng) tạo lại
  // được tổ hợp đó. Chỉ query thêm khi thực sự đụng tới 1 trong 2 trường.
  if ("enrollMode" in data || "priceCents" in data) {
    const resultingEnrollMode =
      (data as { enrollMode?: string }).enrollMode ??
      (
        await db.course.findUniqueOrThrow({
          where: { id: courseId },
          select: { enrollMode: true },
        })
      ).enrollMode;
    if (resultingEnrollMode === "invite_only") {
      (data as Record<string, unknown>).priceCents = null;
      (data as Record<string, unknown>).originalPriceCents = null;
    }
  }

  // Giá gốc chỉ có nghĩa khi lớn hơn giá bán: giá gốc ≤ giá bán thì "khuyến mãi" vô nghĩa (hiện sai % giảm).
  // Khoá bán theo gói truy cập không có priceCents phẳng thì không so được ở đây; chỗ hiển thị tự bỏ giá gốc
  // khi nó không lớn hơn giá bán thực (xem discountPercent ở apps/web/src/lib/formatPrice.ts).
  if ("originalPriceCents" in data || "priceCents" in data) {
    const cur = await db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { priceCents: true, originalPriceCents: true },
    });
    const nextPrice = "priceCents" in data ? (data.priceCents as number | null) : cur.priceCents;
    const nextOriginal = "originalPriceCents" in data ? (data.originalPriceCents as number | null) : cur.originalPriceCents;
    if (nextOriginal !== null && nextOriginal !== undefined && nextPrice !== null && nextPrice !== undefined && nextPrice > 0 && nextOriginal <= nextPrice) {
      throw new CourseError("validation_failed", { originalPriceCents: "Giá gốc phải lớn hơn giá bán." });
    }
  }

  await db.course.update({ where: { id: courseId }, data });
  for (const c of changes) {
    await logAudit(
      {
        action: c.action,
        actorUserId,
        payload: { courseId, from: c.from, to: c.to },
      },
      db,
    );
  }

  // B1.5 AC-1.5 — turning personalization on retro-fits tags onto the lessons
  // and questions that already exist, so the learner surfaces light up without
  // the instructor doing a manual tagging pass.
  const personalizationTurnedOn = changes.some(
    (c) => c.action === AUDITED_FLAGS.personalizationEnabled && c.to,
  );
  if (personalizationTurnedOn) {
    await backfillCourseTags(courseId, { force: true }, db);
  }
}

/**
 * Admin đánh dấu / bỏ đánh dấu "khoá mẫu". Chỉ admin nền tảng — khoá của giảng
 * viên nào được đem ra làm mẫu cho người mới là quyết định của nền tảng, không
 * phải của chủ khoá.
 *
 * Chỉ khoá đang published + publicAccess mới đánh dấu được: giảng viên mới chưa
 * ghi danh khoá nào, nên chỉ xem được khoá nếu nó đọc công khai. Đánh dấu một
 * khoá riêng tư sẽ cho ra nút bấm vào là bị chặn.
 */
export async function setCourseSample(
  actorUserId: string,
  courseId: string,
  isSample: boolean,
  db: PrismaClient = prisma,
): Promise<void> {
  if (!(await isAdmin(actorUserId, db))) throw new CourseAuthzError("forbidden");
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { status: true, publicAccess: true, isSample: true },
  });
  if (!course) throw new CourseAuthzError("not_found");
  if (isSample && !(course.status === "published" && course.publicAccess)) {
    throw new CourseError("sample_requires_public");
  }
  // Chỉ lần lật thật mới ghi (lưu lại form không đổi gì thì không phải sự kiện).
  if (course.isSample === isSample) return;
  await db.course.update({ where: { id: courseId }, data: { isSample } });
  await logAudit(
    {
      action: "course.sample.toggled",
      actorUserId,
      payload: { courseId, from: course.isSample, to: isSample },
    },
    db,
  );
}

/**
 * Các khoá mẫu đang xem được. Lọc lại published + publicAccess ở đây (không tin
 * mỗi cờ isSample): khoá từng là mẫu rồi sau đó bị gỡ publish hay chuyển riêng
 * tư thì phải biến khỏi danh sách, không để lại link dẫn tới trang 404.
 */
export async function listSampleCourses(db: PrismaClient = prisma) {
  return db.course.findMany({
    where: { isSample: true, status: "published", publicAccess: true },
    orderBy: { title: "asc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      coverUrl: true,
      level: true,
    },
  });
}

/**
 * Admin bật/tắt "khoá mẫu cho học viên" — thẻ "Thử học ngay" trên trang Bắt đầu của học viên chưa có khoá
 * (docs/hoc-vien/trang-dau-hoc-vien-AC.md, AC3). Tách khỏi `setCourseSample` (mẫu cho giảng viên): hai nhóm
 * cần hai loại khoá khác nhau.
 *
 * "Học thử" ghi danh thật để học viên làm được bài kiểm tra và nhận phản hồi, nên chỉ bật được khi khoá
 * published + tự ghi danh (`enrollMode = open`) + miễn phí; bật cho khoá có phí hay chỉ-link-mời sẽ ra một
 * nút bấm vào là bị chặn. Bật lại khoá đang là mẫu thì đẩy nó lên làm khoá hiện ở trang Bắt đầu.
 */
export async function setCourseLearnerSample(
  actorUserId: string,
  courseId: string,
  on: boolean,
  db: PrismaClient = prisma,
): Promise<void> {
  if (!(await isAdmin(actorUserId, db))) throw new CourseAuthzError("forbidden");
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { status: true, enrollMode: true, priceCents: true, learnerSampleAt: true },
  });
  if (!course) throw new CourseAuthzError("not_found");
  if (on && !isLearnerSampleEligible(course)) {
    throw new CourseError("learner_sample_requires_open_free");
  }
  if (!on && course.learnerSampleAt === null) return;
  await db.course.update({ where: { id: courseId }, data: { learnerSampleAt: on ? new Date() : null } });
  await logAudit(
    {
      action: "course.learner_sample.toggled",
      actorUserId,
      payload: { courseId, from: course.learnerSampleAt !== null, to: on },
    },
    db,
  );
}

function isLearnerSampleEligible(c: {
  status: string;
  enrollMode: string;
  priceCents: number | null;
}): boolean {
  return c.status === "published" && c.enrollMode === "open" && (c.priceCents === null || c.priceCents <= 0);
}

/**
 * Khoá mẫu cho học viên đang dùng được (bật gần nhất), kèm bài đầu tiên học viên sẽ mở khi bấm "Học thử".
 * Lọc lại điều kiện ở đây chứ không tin mỗi cờ: khoá từng là mẫu rồi bị gỡ publish, đổi sang có phí hay
 * chỉ-link-mời thì phải biến khỏi trang Bắt đầu. Không có bài nào hiện được thì cũng coi như không có mẫu.
 */
export async function getLearnerSampleCourse(db: PrismaClient = prisma) {
  const candidates = await db.course.findMany({
    where: {
      learnerSampleAt: { not: null },
      status: "published",
      enrollMode: "open",
      OR: [{ priceCents: null }, { priceCents: { lte: 0 } }],
    },
    orderBy: { learnerSampleAt: "desc" },
    take: 3,
    select: {
      id: true,
      slug: true,
      title: true,
      level: true,
      // Bài bị khoá thì học viên bấm vào là bị chặn — "Học thử" phải mở ngay được.
      modules: {
        where: { isHidden: false, isLocked: false },
        orderBy: { orderIndex: "asc" },
        select: {
          lessons: {
            where: { isHidden: false, isLocked: false },
            orderBy: { orderIndex: "asc" },
            take: 1,
            select: { id: true, title: true, durationSec: true },
          },
        },
      },
    },
  });
  for (const c of candidates) {
    const firstLesson = c.modules.flatMap((m) => m.lessons)[0];
    if (firstLesson) {
      return { id: c.id, slug: c.slug, title: c.title, level: c.level, firstLesson };
    }
  }
  return null;
}

/**
 * Hard-delete a course. Only allowed when:
 *   - actor can edit (instructor/admin), and
 *   - course has zero enrollments (Enrollment.course has no cascade — DB would
 *     reject anyway, we surface a clean error first), and
 *   - `confirmTitle` matches the course's current title exactly (UX guard
 *     against accidental clicks).
 *
 * Cascades to modules/lessons/contentItems/quizzes/questions/options/assignments
 * via Prisma onDelete=Cascade. `LearningEvent` rows reference courseId only as
 * an unconstrained string in payload — they remain (append-only, §4.5).
 */
export async function deleteCourse(
  actorUserId: string,
  courseId: string,
  confirmTitle: string,
  options: { force?: boolean } = {},
  db: PrismaClient = prisma,
): Promise<{ deletedEnrollments: number }> {
  await assertIsOwner(actorUserId, courseId, db);
  const course = await db.course.findUniqueOrThrow({
    where: { id: courseId },
    select: { id: true, title: true, slug: true },
  });
  if (confirmTitle !== course.title) {
    throw new CourseError("title_mismatch");
  }
  const enrollCount = await db.enrollment.count({ where: { courseId } });
  if (enrollCount > 0 && !options.force) {
    throw new CourseError("has_enrollments", { count: enrollCount });
  }
  return db.$transaction(async (tx) => {
    let deletedEnrollments = 0;
    if (enrollCount > 0) {
      // Enrollment.course has no onDelete:Cascade — wipe explicitly when forced.
      const r = await tx.enrollment.deleteMany({ where: { courseId } });
      deletedEnrollments = r.count;
    }
    await tx.course.delete({ where: { id: courseId } });
    await logAudit(
      {
        action: "course.deleted",
        actorUserId,
        payload: {
          courseId,
          slug: course.slug,
          title: course.title,
          forced: enrollCount > 0,
          deletedEnrollments,
        },
      },
      tx,
    );
    return { deletedEnrollments };
  });
}

export async function archiveCourse(
  actorUserId: string,
  courseId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const course = await db.course.findUniqueOrThrow({ where: { id: courseId } });
  if (course.status === "archived") return;
  await db.course.update({
    where: { id: courseId },
    data: { status: "archived" },
  });
  await logAudit(
    { action: "course.archived", actorUserId, payload: { courseId } },
    db,
  );
}

export async function bumpCourseVersion(
  actorUserId: string,
  courseId: string,
  db: PrismaClient = prisma,
): Promise<{ version: number }> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const updated = await db.course.update({
    where: { id: courseId },
    data: { version: { increment: 1 } },
  });
  await logAudit(
    {
      action: "course.version.bumped",
      actorUserId,
      payload: { courseId, newVersion: updated.version },
    },
    db,
  );
  return { version: updated.version };
}

/**
 * Publish gate: every lesson must have ≥1 skill tag — but only when the course
 * has personalization enabled. Courses with personalizationEnabled=false run as
 * standard LMS and skip the skill-tag check entirely (see project_personalization_toggle).
 */
export async function publishCourse(
  actorUserId: string,
  courseId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const course = await db.course.findUniqueOrThrow({ where: { id: courseId } });
  if (course.status === "archived") {
    throw new CourseError("invalid_status_transition", "cannot publish archived course");
  }

  if (course.personalizationEnabled) {
    await backfillCourseTags(courseId, { force: true }, db);
    const untagged = await db.$queryRaw<Array<{ id: string; title: string }>>`
      SELECT l.id, l.title
      FROM "Lesson" l
      JOIN "Module" m ON m.id = l."moduleId"
      LEFT JOIN "ContentSkillMapping" csm
        ON csm."contentId" = l.id AND csm."contentType" = 'lesson'
      WHERE m."courseId" = ${courseId}
      GROUP BY l.id, l.title
      HAVING COUNT(csm.id) = 0
    `;
    if (untagged.length > 0) {
      throw new CourseError("lessons_missing_skills", { lessons: untagged });
    }
  }

  await db.course.update({
    where: { id: courseId },
    data: { status: "published", publishedAt: new Date() },
  });
  await logAudit(
    { action: "course.published", actorUserId, payload: { courseId } },
    db,
  );
}

export interface CatalogQuery {
  category?: string;
  level?: string;
  language?: string;
  q?: string;
  cursor?: string;
  limit?: number;
}

const CatalogQuerySchema = z.object({
  category: z.string().max(80).optional(),
  level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  language: z.string().min(2).max(10).optional(),
  q: z.string().max(200).optional(),
  /** Chỉ các khoá có slug trong danh sách (vd khoá của một space ở /catalog). Danh sách rỗng → không có khoá nào. */
  slugs: z.array(z.string().min(1).max(120)).max(200).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

/** Public catalog — only published courses. */
export async function listPublishedCourses(
  rawQuery: unknown,
  db: PrismaClient = prisma,
) {
  const parsed = CatalogQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw new CourseError("validation_failed", parsed.error.flatten());
  const q = parsed.data;

  const items = await db.course.findMany({
    where: {
      status: "published",
      ...(q.category ? { category: q.category } : {}),
      ...(q.level ? { level: q.level } : {}),
      ...(q.language ? { language: q.language } : {}),
      ...(q.slugs ? { slug: { in: q.slugs } } : {}),
      ...(q.q
        ? {
            OR: [
              { title: { contains: q.q, mode: "insensitive" } },
              { description: { contains: q.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    take: q.limit + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      level: true,
      category: true,
      language: true,
      coverUrl: true,
      publishedAt: true,
      priceCents: true,
      originalPriceCents: true,
      currency: true,
      personalizationEnabled: true,
      publicAccess: true,
      // Khoá bán theo CourseAccessPlan (1 năm/2 năm/vĩnh viễn) có thể không
      // có priceCents phẳng nữa — catalog card cần biết "từ giá nào" thay vì
      // hiện nhầm "Miễn phí".
      accessPlans: {
        where: { isActive: true },
        orderBy: { priceCents: "asc" },
        take: 1,
        select: { priceCents: true, currency: true },
      },
    },
  });

  const hasMore = items.length > q.limit;
  const trimmed = hasMore ? items.slice(0, q.limit) : items;
  const nextCursor = hasMore ? trimmed[trimmed.length - 1]!.id : null;
  const mapped = trimmed.map(({ accessPlans, ...c }) => ({
    ...c,
    cheapestAccessPlan: accessPlans[0] ?? null,
  }));
  return { items: mapped, nextCursor };
}

/** Returns full course tree. Visibility: published OR (actor can edit). */
export async function getCourseDetail(
  idOrSlug: string,
  actorUserId: string | null,
  db: PrismaClient = prisma,
) {
  const where = idOrSlug.includes("-") && idOrSlug.length < 36
    ? { slug: idOrSlug }
    : isUuid(idOrSlug)
      ? { id: idOrSlug }
      : { slug: idOrSlug };

  const course = await db.course.findUnique({
    where,
    include: {
      modules: {
        orderBy: { orderIndex: "asc" },
        include: {
          lessons: {
            orderBy: { orderIndex: "asc" },
            include: {
              // Trang catalog chỉ cần biết bài có video (và dài bao lâu) — không kéo payload của mọi khối. Lọc theo
              // `type: "video"` chứ không đọc `type` từng khối: DB production có thể có loại khối mới hơn Prisma client.
              contentItems: {
                where: { type: "video", isHidden: false },
                orderBy: { orderIndex: "asc" },
                select: { payload: true },
              },
              skillTags: { include: { skill: true } },
            },
          },
        },
      },
      instructors: { include: { user: { select: { id: true, displayName: true } } } },
    },
  });
  if (!course) throw new CourseError("not_found");

  if (course.status !== "published") {
    if (!actorUserId) throw new CourseError("not_found"); // 404, don't leak existence
    const ok = await canEditCourseInline(actorUserId, course.id, db);
    if (!ok) throw new CourseError("not_found");
  }
  return course;
}

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

// Inline version to avoid circular import via authz.ts.
async function canEditCourseInline(
  userId: string,
  courseId: string,
  db: PrismaClient,
): Promise<boolean> {
  const [admin, ci] = await Promise.all([
    db.userRole.findFirst({
      where: { userId, role: { name: RoleName.Admin } },
      select: { id: true },
    }),
    db.courseInstructor.findUnique({
      where: { courseId_userId: { courseId, userId } },
      select: { id: true },
    }),
  ]);
  return admin !== null || ci !== null;
}

/** Cây con của một chương (bài, nội dung, bài tập, quiz, câu hỏi, nhãn kỹ năng) khi sao chép. */
export const MODULE_TREE_INCLUDE = {
          lessons: {
            orderBy: { orderIndex: "asc" },
            include: {
              contentItems: { orderBy: { orderIndex: "asc" } },
              skillTags: { include: { skill: { select: { code: true } } } },
              quizzes: {
                include: {
                  questions: {
                    orderBy: { orderIndex: "asc" },
                    include: {
                      options: { orderBy: { orderIndex: "asc" } },
                      skillTags: { include: { skill: { select: { code: true } } } },
                    },
                  },
                },
              },
              assignments: true,
            },
          },
} as const satisfies Prisma.ModuleInclude;

export type ModuleTree = Prisma.ModuleGetPayload<{ include: typeof MODULE_TREE_INCLUDE }>;

/**
 * Sao chép MỘT chương cùng toàn bộ cây con vào khoá `newCourseId` ở vị trí `orderIndex`. Không kiểm quyền:
 * người gọi phải tự kiểm. `sessionNo` (giáo án theo buổi) được giữ nguyên. Dùng bởi duplicateCourse và
 * giáo trình dựng sẵn (CENTER C3).
 */
export async function cloneModuleTree(
  tx: Prisma.TransactionClient,
  m: ModuleTree,
  newCourseId: string,
  orderIndex: number,
): Promise<{ moduleId: string; lessonIdMap: Map<string, string> }> {
  const lessonIdMap = new Map<string, string>();
  const newModule = await tx.module.create({
    data: {
      courseId: newCourseId,
      title: m.title,
      orderIndex,
        sessionNo: m.sessionNo,
    },
  });
  for (const l of m.lessons) {
    const newLesson = await tx.lesson.create({
      data: {
        moduleId: newModule.id,
        title: l.title,
        description: l.description,
        orderIndex: l.orderIndex,
        completionThresholdPct: l.completionThresholdPct,
        durationSec: l.durationSec,
        languageSkill: l.languageSkill,
      },
    });
    lessonIdMap.set(l.id, newLesson.id);
    for (const c of l.contentItems) {
      const newContent = await tx.contentItem.create({
        data: {
          lessonId: newLesson.id,
          type: c.type,
          // Khối "Đề thi" (exam_ref): đề thuộc khoá gốc nên bản sao bỏ liên kết (hiện "Chưa chọn đề"), không nhân bản đề.
          payload:
            c.payload === null
              ? Prisma.JsonNull
              : c.type === "exam_ref"
                ? ({ ...(c.payload as Record<string, unknown>), examId: null } as Prisma.InputJsonValue)
                : (c.payload as Prisma.InputJsonValue),
          orderIndex: c.orderIndex,
        },
      });
      await attachLessonActivity(tx, newLesson.id, "content", newContent.id);
      // Bài luyện: sao chép SÂU đề ẩn sang khoá mới (đoạn, câu, tệp đính kèm độc lập với khoá gốc).
      if (c.type === "exam_practice") {
        await copyOwnedPracticeExam(tx, {
          sourceContentItemId: c.id,
          targetContentItemId: newContent.id,
          targetCourseId: newCourseId,
        });
      }
    }
    for (const t of l.skillTags) {
      if (isAutoLessonSkillCode(t.skill.code)) continue;
      await tx.contentSkillMapping.create({
        data: {
          contentType: "lesson",
          contentId: newLesson.id,
          skillId: t.skillId,
          coverageWeight: t.coverageWeight,
        },
      });
    }
    await ensureLessonTag(newLesson.id, tx);
    for (const a of l.assignments) {
      const newAssignment = await tx.assignment.create({
        data: {
          lessonId: newLesson.id,
          title: a.title,
          description: a.description,
          dueAt: a.dueAt,
          maxScore: a.maxScore,
          // Cấu hình chấm: trước đây rơi về mặc định ⇒ bản sao mất rubric.
          rubricText: a.rubricText,
          pedagogicalIntent: a.pedagogicalIntent,
          responseFormat: a.responseFormat,
          assessmentModes: a.assessmentModes,
          requireSelfRating: a.requireSelfRating,
          requireReflection: a.requireReflection,
          countsTowardGrade: a.countsTowardGrade,
          // Nhóm KHÔNG được chép sang khoá mới — chỉ chế độ nộp.
          submissionMode: a.submissionMode,
        },
      });
      await attachLessonActivity(tx, newLesson.id, "assignment", newAssignment.id);
    }
    for (const q of l.quizzes) {
      const newQuiz = await tx.quiz.create({
        data: {
          lessonId: newLesson.id,
          courseId: newCourseId,
          title: q.title,
          description: q.description,
          difficulty: q.difficulty,
          timeLimitSec: q.timeLimitSec,
          maxAttempts: q.maxAttempts,
          randomizeOrder: q.randomizeOrder,
          requireConfidence: q.requireConfidence,
          // cuepointOnly + tournamentMissionId default false/null on copy,
          // so the clone goes into the lesson timeline (not as cuepoint).
        },
      });
      // Only regular quizzes (not cuepoint, not tournament-bound) get a
      // LessonActivity row. Duplicate doesn't carry tournament bindings.
      await attachLessonActivity(tx, newLesson.id, "quiz", newQuiz.id);
      for (const qq of q.questions) {
        const newQuestion = await tx.quizQuestion.create({
          data: {
            quizId: newQuiz.id,
            type: qq.type,
            prompt: qq.prompt,
            explanation: qq.explanation,
            points: qq.points,
            orderIndex: qq.orderIndex,
            extra: qq.extra === null ? Prisma.JsonNull : (qq.extra as Prisma.InputJsonValue),
            options: {
              create: qq.options.map((o) => ({
                label: o.label,
                isCorrect: o.isCorrect,
                orderIndex: o.orderIndex,
                misconceptionId: o.misconceptionId,
                extra: o.extra === null ? Prisma.JsonNull : (o.extra as Prisma.InputJsonValue),
              })),
            },
          },
        });
        for (const t of qq.skillTags) {
          if (isAutoLessonSkillCode(t.skill.code)) continue;
          await tx.questionSkillTag.create({
            data: { questionId: newQuestion.id, skillId: t.skillId },
          });
        }
        await ensureQuestionTag(newQuestion.id, tx);
      }
    }
  }

  return { moduleId: newModule.id, lessonIdMap };
}

/**
 * Deep-clone a course (modules, lessons, content items, quizzes, questions,
 * options, skill tags). NEW course is `draft` and version=1; the actor becomes
 * the owner instructor. Does NOT clone enrollments, attempts, or learning
 * events — those belong to learners on the original.
 */
export async function duplicateCourse(
  actorUserId: string,
  sourceCourseId: string,
  db: PrismaClient = prisma,
): Promise<{ courseId: string }> {
  await assertCanEditCourse(actorUserId, sourceCourseId, db);
  return cloneCourseUnchecked(actorUserId, sourceCourseId, db);
}

export interface CloneCourseOptions {
  /** Tên khoá mới; mặc định "<tên gốc> (copy)". */
  title?: string;
  /** Gốc của slug khoá mới; mặc định "<slug gốc>-copy". */
  slugBase?: string;
  /** Khoá mới là bản sao của giáo trình dựng sẵn (CENTER C3). */
  sourcePack?: { id: string; version: number };
  /**
   * Khoá mới thuộc tổ chức này thay vì tổ chức của khoá gốc, và KHÔNG thừa hưởng giá hay chế độ công khai
   * của khoá gốc (dùng khi sao một khoá của người khác về tài khoản mình).
   */
  asOwnCopyOfOrg?: { organizationId: string | null };
}

/**
 * Như duplicateCourse nhưng KHÔNG kiểm quyền sửa khoá gốc: người gọi phải tự kiểm (vd giáo trình dựng sẵn
 * đã xuất bản thì giảng viên nào cũng được sao). Không export ra ngoài core-lms cho giao diện dùng trực tiếp.
 */
export async function cloneCourseUnchecked(
  actorUserId: string,
  sourceCourseId: string,
  db: PrismaClient = prisma,
  opts: CloneCourseOptions = {},
): Promise<{ courseId: string }> {
  const src = await db.course.findUniqueOrThrow({
    where: { id: sourceCourseId },
    include: { modules: { orderBy: { orderIndex: "asc" }, include: MODULE_TREE_INCLUDE } },
  });

  const newSlug = await uniqueCourseSlug(opts.slugBase ?? `${src.slug}-copy`, db);

  return db.$transaction(async (tx) => {
    const newCourse = await tx.course.create({
      data: {
        slug: newSlug,
        title: opts.title ?? `${src.title} (copy)`,
        description: src.description,
        language: src.language,
        level: src.level,
        category: src.category,
        coverUrl: src.coverUrl,
        // Copy characteristic fields so the duplicate behaves identically
        // to source once published. Previously these were dropped to defaults,
        // causing the copy to lose personalization / pricing / org scope and
        // appear "hidden" or misconfigured to learners after publish.
        personalizationEnabled: src.personalizationEnabled,
        // LANG G8 — chế độ ngoại ngữ (kéo theo nhãn kỹ năng của bài, bên dưới).
        languageMode: src.languageMode,
        publicAccess: opts.asOwnCopyOfOrg ? false : src.publicAccess,
        priceCents: opts.asOwnCopyOfOrg ? null : src.priceCents,
        currency: src.currency,
        organizationId: opts.asOwnCopyOfOrg ? opts.asOwnCopyOfOrg.organizationId : src.organizationId,
        sourcePackId: opts.sourcePack?.id ?? null,
        sourcePackVersion: opts.sourcePack?.version ?? null,
        status: "draft",
        version: 1,
      },
    });
    await tx.courseInstructor.create({
      data: { courseId: newCourse.id, userId: actorUserId, role: "owner" },
    });

    const lessonIdMap = new Map<string, string>();
    for (const m of src.modules) {
      const { lessonIdMap: ids } = await cloneModuleTree(tx, m, newCourse.id, m.orderIndex);
      for (const [a, b] of ids) lessonIdMap.set(a, b);
    }
    // CENTER K — bảng phân phối chương trình đi theo bản sao, trỏ vào bài của bản sao.
    await cloneCourseSessionPlan(tx, sourceCourseId, newCourse.id, lessonIdMap);

    await logAudit(
      {
        action: "course.duplicated",
        actorUserId,
        payload: { sourceCourseId, newCourseId: newCourse.id },
      },
      tx,
    );

    return { courseId: newCourse.id };
  });
}

export { CourseAuthzError };
