import { prisma, type Course, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { emitEvent } from "./events";
import { sendTemplatedEmail } from "../email/templates";

export class EnrollError extends Error {
  constructor(
    public readonly code:
      | "course_not_found"
      | "course_not_enrollable"
      | "payment_required"
      | "invalid_invite_code"
      | "not_enrolled"
      | "not_active"
      | "invite_required",
  ) {
    super(code);
  }
}

export interface EnrollResult {
  enrollmentId: string;
  courseVersion: number;
  created: boolean;
}

export interface EnrollOptions {
  skipPaymentCheck?: boolean;
  /** Base URL for links inside the welcome email. Skips welcome send if omitted. */
  baseUrl?: string;
  /** CourseSection to enroll into. Omit to fall back to the course's default section. */
  sectionId?: string;
}

/**
 * Resolve (creating if missing) the "Học viên chưa gán lớp" default
 * CourseSection for a course — the roster enrollments fall into when they
 * don't come through an invite link (direct free-enroll, paid checkout,
 * bulk-import). Mirrors the migration backfill for pre-A6 courses; new
 * courses get theirs lazily on first enrollment.
 */
export async function resolveDefaultSectionId(
  courseId: string,
  db: PrismaClient,
): Promise<string> {
  const existing = await db.courseSection.findFirst({
    where: { courseId, isDefault: true },
    select: { id: true },
  });
  if (existing) return existing.id;
  try {
    const created = await db.courseSection.create({
      data: { courseId, name: "Học viên chưa gán lớp", isDefault: true },
      select: { id: true },
    });
    return created.id;
  } catch (e) {
    // Race: another request created it concurrently — re-fetch instead of failing.
    if ((e as { code?: string }).code === "P2002") {
      const race = await db.courseSection.findFirst({
        where: { courseId, isDefault: true },
        select: { id: true },
      });
      if (race) return race.id;
    }
    throw e;
  }
}

async function createEnrollment(
  userId: string,
  course: Course,
  sectionId: string,
  db: PrismaClient,
  opts?: Pick<EnrollOptions, "baseUrl">,
): Promise<EnrollResult> {
  const enrollment = await db.enrollment.create({
    data: {
      userId,
      courseId: course.id,
      sectionId,
      courseVersion: course.version,
      status: "active",
    },
  });
  await emitEvent(
    userId,
    LearningEventType.EnrollmentCreated,
    {
      enrollmentId: enrollment.id,
      courseId: course.id,
      courseVersion: course.version,
      sectionId,
    },
    { courseId: course.id, eventKey: `enrollment.created:${enrollment.id}` },
    db,
  );

  // Welcome email — best-effort, never blocks enrollment. Skip if caller
  // didn't pass a baseUrl (e.g. internal calls, tests).
  if (opts?.baseUrl) {
    try {
      const user = await db.user.findUniqueOrThrow({
        where: { id: userId },
        select: { email: true, displayName: true },
      });
      const courseUrl = `${opts.baseUrl.replace(/\/$/, "")}/learn/${course.slug}`;
      await sendTemplatedEmail({
        key: "course.welcome",
        to: user.email,
        organizationId: course.organizationId,
        variables: {
          learnerName: user.displayName,
          courseTitle: course.title,
          courseUrl,
        },
      });
    } catch {
      // Email failure must not break enrollment. Errors are surfaced via
      // sendEmail's SendResult, which we don't propagate here.
    }
  }

  return {
    enrollmentId: enrollment.id,
    courseVersion: enrollment.courseVersion,
    created: true,
  };
}

/** Shared idempotency + payment gate, used by both enrollInCourse and enrollBySectionCode. */
async function enrollUserInResolvedCourse(
  userId: string,
  course: Course,
  sectionId: string,
  db: PrismaClient,
  opts?: Pick<EnrollOptions, "skipPaymentCheck" | "baseUrl">,
): Promise<EnrollResult> {
  const existing = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: course.id } },
  });
  if (existing && existing.status === "dropped") {
    // Học viên đã tự rời khoá (xem leaveCourse): ghi danh lại = mở lại đúng row cũ,
    // giữ tiến độ, không tạo row mới (userId+courseId là unique).
    await assertPaidOrSkipped(userId, course, db, opts);
    await db.enrollment.update({
      where: { id: existing.id },
      data: { status: "active" },
    });
    await emitEvent(
      userId,
      LearningEventType.EnrollmentStatusChanged,
      { enrollmentId: existing.id, courseId: course.id, from: "dropped", to: "active", changedBy: userId },
      { courseId: course.id, eventKey: `enrollment.status_changed:${existing.id}:${Date.now()}` },
      db,
    );
    return { enrollmentId: existing.id, courseVersion: existing.courseVersion, created: false };
  }
  if (existing) {
    return {
      enrollmentId: existing.id,
      courseVersion: existing.courseVersion,
      created: false,
    };
  }

  await assertPaidOrSkipped(userId, course, db, opts);
  return createEnrollment(userId, course, sectionId, db, { baseUrl: opts?.baseUrl });
}

/** Cổng thanh toán: khoá có giá (hoặc có gói truy cập đang bán) phải có Order đã trả.
 *  Webhook tự ghi danh khi trả tiền, nên nhánh này chỉ chạy khi học viên tự ghi danh qua UI.
 *  Bỏ qua khi admin tắt thanh toán. */
async function assertPaidOrSkipped(
  userId: string,
  course: Course,
  db: PrismaClient,
  opts?: Pick<EnrollOptions, "skipPaymentCheck">,
): Promise<void> {
  // Khoá bán theo GÓI TRUY CẬP (CourseAccessPlan) thường không có priceCents phẳng; nếu chỉ nhìn priceCents thì
  // khoá chỉ-có-gói ghi danh miễn phí được qua API dù giao diện đã ẩn nút. Có gói đang bán cũng là khoá có phí.
  const hasActivePlan =
    !opts?.skipPaymentCheck &&
    (await db.courseAccessPlan.count({ where: { courseId: course.id, isActive: true } })) > 0;
  if (!opts?.skipPaymentCheck && ((course.priceCents !== null && course.priceCents > 0) || hasActivePlan)) {
    const paidOrder = await db.order.findFirst({
      where: { userId, courseId: course.id, status: "paid" },
    });
    if (!paidOrder) {
      throw new EnrollError("payment_required");
    }
  }
}

/**
 * Học viên tự rời khoá: đổi status "active" → "dropped" (không xoá row).
 * Giữ nguyên tiến độ và lịch sử; isUserEnrolled() coi "dropped" là chưa ghi danh,
 * nên học viên mất quyền vào bài học. Ghi danh lại sẽ mở lại đúng row này.
 * Chỉ áp dụng cho enrollment đang "active" — "completed" giữ nguyên để không mất chứng chỉ.
 */
export async function leaveCourse(
  userId: string,
  courseId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  const e = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, status: true },
  });
  if (!e) throw new EnrollError("not_enrolled");
  if (e.status !== "active") throw new EnrollError("not_active");

  await db.enrollment.update({ where: { id: e.id }, data: { status: "dropped" } });
  await emitEvent(
    userId,
    LearningEventType.EnrollmentStatusChanged,
    { enrollmentId: e.id, courseId, from: "active", to: "dropped", changedBy: userId },
    { courseId, eventKey: `enrollment.status_changed:${e.id}:${Date.now()}` },
    db,
  );
}

/**
 * Enroll user into a course. Idempotent: if already enrolled, returns existing
 * enrollment with `created: false`.
 *
 * TODO(A9 — Payment): for paid courses, gate on `user.emailVerifiedAt !== null`
 * and on a successful payment intent. Phase 0 has no `Course.price` field —
 * all courses are free.
 */
export async function enrollInCourse(
  userId: string,
  courseId: string,
  db: PrismaClient = prisma,
  opts?: EnrollOptions,
): Promise<EnrollResult> {
  const course = await db.course.findUnique({ where: { id: courseId } });
  if (!course) throw new EnrollError("course_not_found");

  // B16 — khoá chỉ nhận người vào bằng link mời lớp. Chặn ở đây chứ không chỉ
  // ẩn nút ở trang giới thiệu: ẩn nút chỉ giấu đường đi, còn ai gọi thẳng API
  // vẫn ghi danh được — mà đó đúng là kiểu đăng ký tràn lan cần chặn.
  //
  // `enrollBySectionCode` không đi qua nhánh này, nên link mời vẫn dùng bình
  // thường.
  if (course.enrollMode === "invite_only") {
    throw new EnrollError("invite_required");
  }
  if (course.status !== "published") {
    throw new EnrollError("course_not_enrollable");
  }

  const sectionId = opts?.sectionId ?? (await resolveDefaultSectionId(courseId, db));
  return enrollUserInResolvedCourse(userId, course, sectionId, db, opts);
}

export interface SectionInvitePreview {
  courseTitle: string;
  courseSlug: string;
  sectionName: string;
  /** Lớp người này đang thuộc về, nếu đã ghi danh khoá đó. */
  current: { sectionName: string; isDefault: boolean } | null;
  /** Đã ở đúng lớp của mã này rồi. */
  alreadyHere: boolean;
}

/**
 * Người mở link mời đang ở đâu, để trang mời nói đúng chuyện sẽ xảy ra.
 *
 * Trước đây trang chỉ hỏi "tham gia lớp học?" cho mọi trường hợp, kể cả người
 * đã ghi danh khoá đó bằng đường khác — bấm xong thì báo thành công nhưng lớp
 * giữ nguyên, và không ai biết. Xem `switchSectionByCode`.
 */
export async function previewSectionInvite(
  userId: string | null,
  inviteCode: string,
  db: PrismaClient = prisma,
): Promise<SectionInvitePreview | null> {
  const section = await db.courseSection.findUnique({
    where: { inviteCode },
    select: {
      id: true,
      name: true,
      isDefault: true,
      courseId: true,
      course: { select: { title: true, slug: true } },
    },
  });
  if (!section || section.isDefault) return null;

  const enrollment = userId
    ? await db.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId: section.courseId } },
        select: { sectionId: true, section: { select: { name: true, isDefault: true } } },
      })
    : null;

  return {
    courseTitle: section.course.title,
    courseSlug: section.course.slug,
    sectionName: section.name,
    current: enrollment
      ? { sectionName: enrollment.section.name, isDefault: enrollment.section.isDefault }
      : null,
    alreadyHere: enrollment?.sectionId === section.id,
  };
}

/**
 * Chuyển một người đã ghi danh sang lớp của mã mời này.
 *
 * Tách khỏi `enrollBySectionCode` và cần một lần xác nhận riêng ở giao diện:
 * tự động chuyển thì một sinh viên bấm nhầm link của lớp khác sẽ lặng lẽ rời
 * khỏi lớp giảng viên đã xếp, và với một khoá đang chạy thực nghiệm thì đó là
 * đổi luôn nhóm đối chứng của em ấy.
 */
export async function switchSectionByCode(
  userId: string,
  inviteCode: string,
  db: PrismaClient = prisma,
): Promise<{ sectionName: string; courseSlug: string }> {
  const section = await db.courseSection.findUnique({
    where: { inviteCode },
    select: {
      id: true,
      name: true,
      isDefault: true,
      courseId: true,
      course: { select: { slug: true } },
    },
  });
  if (!section || section.isDefault) throw new EnrollError("invalid_invite_code");

  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: section.courseId } },
    select: { id: true, sectionId: true },
  });
  if (!enrollment) throw new EnrollError("not_enrolled");

  if (enrollment.sectionId !== section.id) {
    await db.enrollment.update({
      where: { id: enrollment.id },
      data: { sectionId: section.id },
    });
    await emitEvent(
      userId,
      LearningEventType.EnrollmentSectionChanged,
      {
        enrollmentId: enrollment.id,
        courseId: section.courseId,
        fromSectionId: enrollment.sectionId,
        toSectionId: section.id,
        via: "invite_link",
      },
      { courseId: section.courseId },
      db,
    );
  }

  return { sectionName: section.name, courseSlug: section.course.slug };
}

/**
 * Self-enroll via a CourseSection invite link (`/enroll/[code]`). Idempotent
 * the same way as `enrollInCourse` — re-joining just returns the existing
 * enrollment. The default (isDefault=true) section is never invite-joinable.
 */
/**
 * Ghi danh sau khi bằng chứng thanh toán đã được xác minh NGOÀI đường
 * Order/Stripe (ví dụ: mã kích hoạt do giảng viên phát cho người đã trả
 * tiền). Bỏ qua payment gate như enrollBySectionCode bỏ qua nó cho link mời —
 * cùng triết lý: cả hai đều là kênh giảng viên tự cấp quyền, orthogonal với
 * self-enroll công khai.
 */
export async function enrollWithVerifiedPayment(
  userId: string,
  course: Course,
  db: PrismaClient,
  opts?: Pick<EnrollOptions, "baseUrl" | "sectionId">,
): Promise<EnrollResult> {
  if (course.status !== "published") {
    throw new EnrollError("course_not_enrollable");
  }
  const sectionId = opts?.sectionId ?? (await resolveDefaultSectionId(course.id, db));
  return enrollUserInResolvedCourse(userId, course, sectionId, db, {
    skipPaymentCheck: true,
    baseUrl: opts?.baseUrl,
  });
}

export async function enrollBySectionCode(
  userId: string,
  inviteCode: string,
  db: PrismaClient = prisma,
  opts?: Pick<EnrollOptions, "skipPaymentCheck" | "baseUrl">,
): Promise<EnrollResult> {
  const section = await db.courseSection.findUnique({
    where: { inviteCode },
    include: { course: true },
  });
  if (!section || section.isDefault) throw new EnrollError("invalid_invite_code");
  if (section.course.status !== "published") {
    throw new EnrollError("course_not_enrollable");
  }

  return enrollUserInResolvedCourse(userId, section.course, section.id, db, opts);
}

export async function isUserEnrolled(
  userId: string,
  courseId: string,
  db: PrismaClient = prisma,
): Promise<boolean> {
  const e = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, status: true, accessExpiresAt: true },
  });
  if (e === null || e.status === "dropped" || e.status === "refunded" || e.status === "expired") {
    return false;
  }
  // Live-check: chặn ngay cả khi cron reaper (enrollment-access-expiry-check)
  // chưa kịp chuyển status sang "expired" — không đợi tới 24h.
  if (e.accessExpiresAt !== null && e.accessExpiresAt <= new Date()) return false;
  return true;
}

export async function listEnrollmentsForUser(
  userId: string,
  db: PrismaClient = prisma,
) {
  return db.enrollment.findMany({
    where: {
      userId,
      status: { in: ["active", "completed"] },
      OR: [{ accessExpiresAt: null }, { accessExpiresAt: { gt: new Date() } }],
    },
    orderBy: { enrolledAt: "desc" },
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          coverUrl: true,
          level: true,
          language: true,
        },
      },
    },
  });
}
