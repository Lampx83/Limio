import { prisma, type PrismaClient } from "@feedbackme/db";
import { resolveCourseOwner, type StoredFileKind } from "./ledger";

/**
 * Gán "dung lượng này tính cho ai" theo tham chiếu.
 *
 * Vì sao phải làm SAU khi upload: lúc upload video/ảnh bài giảng, bài học chưa
 * có (xem lesson-media/videos/route.ts — "uploads happen before the content row
 * is created"), nên chưa biết khoá nào. Chỉ khi bài học lưu URL của file thì mới
 * lần ra được khoá → chủ khoá.
 *
 * Chạy lại được nhiều lần (idempotent): chỉ xét dòng chưa được gán theo tham
 * chiếu. File chưa ai tham chiếu vẫn tính cho người upload, nhưng được đóng dấu
 * `attributedAt` (lần xét gần nhất) để lượt sau xét dòng khác trước.
 */

type Reference = { courseId: string | null; billedUserId: string | null; source: string };

// `position(x in y)` thay cho LIKE: tên file không cần escape `%`/`_`.
async function findReference(
  db: PrismaClient,
  kind: StoredFileKind,
  leaf: string,
): Promise<Reference | null> {
  switch (kind) {
    case "lesson_video":
    case "lesson_audio":
    case "lesson_image":
    case "lesson_pdf":
    case "lesson_html":
    case "lesson_file":
    case "lesson_transcript": {
      // URL nằm trong payload của ContentItem, hoặc nhúng trong mô tả bài học.
      const rows = await db.$queryRaw<Array<{ courseId: string }>>`
        SELECT m."courseId" AS "courseId"
        FROM "Lesson" l
        JOIN "Module" m ON m.id = l."moduleId"
        WHERE position(${leaf} in coalesce(l.description, '')) > 0
           OR EXISTS (
             SELECT 1 FROM "ContentItem" ci
             WHERE ci."lessonId" = l.id AND position(${leaf} in ci.payload::text) > 0
           )
        LIMIT 1`;
      return rows[0]
        ? { courseId: rows[0].courseId, billedUserId: null, source: "content_item" }
        : null;
    }
    case "lesson_narration": {
      // Tệp giọng đọc do hệ thống tạo (không có người upload): khoá nằm ở bài học mà bản ghi lời giảng / podcast gắn vào.
      const rows = await db.$queryRaw<Array<{ courseId: string }>>`
        SELECT m."courseId" AS "courseId"
        FROM "LessonNarration" n
        JOIN "Lesson" l ON l.id = n."lessonId"
        JOIN "Module" m ON m.id = l."moduleId"
        WHERE position(${leaf} in coalesce(n."audioKey", '')) > 0
        LIMIT 1`;
      return rows[0]
        ? { courseId: rows[0].courseId, billedUserId: null, source: "lesson_narration" }
        : null;
    }
    case "scorm_package":
    case "h5p_package": {
      // `leaf` của key `scorm/<id>` chính là packageId; bài học tham chiếu nó trong payload.
      const rows = await db.$queryRaw<Array<{ courseId: string }>>`
        SELECT m."courseId" AS "courseId"
        FROM "ContentItem" ci
        JOIN "Lesson" l ON l.id = ci."lessonId"
        JOIN "Module" m ON m.id = l."moduleId"
        WHERE ci.payload->>'packageId' = ${leaf}
        LIMIT 1`;
      return rows[0]
        ? { courseId: rows[0].courseId, billedUserId: null, source: "content_item" }
        : null;
    }
    case "practice_answer": {
      // Bản ghi âm cuối của học viên cho câu mở trong Bài luyện: tính cho khoá của đề ẩn.
      const rows = await db.$queryRaw<Array<{ courseId: string | null }>>`
        SELECT e."courseId" AS "courseId"
        FROM "ExamPracticeAnswer" a
        JOIN "ExamPracticeSession" s ON s.id = a."sessionId"
        JOIN "Exam" e ON e.id = s."examId"
        WHERE position(${leaf} in coalesce(a."audioKey", '')) > 0
        LIMIT 1`;
      return rows[0]?.courseId
        ? { courseId: rows[0].courseId, billedUserId: null, source: "submission" }
        : null;
    }
    case "submission": {
      const rows = await db.$queryRaw<Array<{ courseId: string }>>`
        SELECT m."courseId" AS "courseId"
        FROM "AssignmentSubmission" s
        JOIN "Assignment" a ON a.id = s."assignmentId"
        JOIN "Lesson" l ON l.id = a."lessonId"
        JOIN "Module" m ON m.id = l."moduleId"
        WHERE position(${leaf} in coalesce(s."attachmentUrl", '')) > 0
        LIMIT 1`;
      return rows[0]
        ? { courseId: rows[0].courseId, billedUserId: null, source: "submission" }
        : null;
    }
    case "exam_asset":
    case "oral_material": {
      const rows =
        kind === "exam_asset"
          ? await db.$queryRaw<Array<{ courseId: string | null; createdById: string | null }>>`
              SELECT e."courseId" AS "courseId", e."createdById" AS "createdById"
              FROM "ExamAsset" x JOIN "Exam" e ON e.id = x."examId"
              WHERE position(${leaf} in x."s3Key") > 0
              LIMIT 1`
          : await db.$queryRaw<Array<{ courseId: string | null; createdById: string | null }>>`
              SELECT e."courseId" AS "courseId", e."createdById" AS "createdById"
              FROM "OralExamMaterial" x JOIN "Exam" e ON e.id = x."examId"
              WHERE position(${leaf} in coalesce(x."s3Key", '')) > 0
              LIMIT 1`;
      const r = rows[0];
      if (!r) return null;
      // Đề độc lập (không gắn khoá): người tạo đề là chủ duy nhất.
      return { courseId: r.courseId, billedUserId: r.courseId ? null : r.createdById, source: kind };
    }
    default:
      return null;
  }
}

const REFERABLE: StoredFileKind[] = [
  "lesson_video",
  "lesson_audio",
  "lesson_image",
  "lesson_pdf",
  "lesson_html",
  "lesson_file",
  "lesson_transcript",
  "lesson_narration",
  "submission",
  "exam_asset",
  "oral_material",
  "scorm_package",
  "h5p_package",
];

export interface AttributionResult {
  /** Số dòng lấy ra trong lượt này (tối đa `limit`). */
  scanned: number;
  /** Số dòng đã thực sự xét (có thể ít hơn `scanned` khi hết thời gian). */
  processed: number;
  /** Đã gán theo tham chiếu (chủ khoá / người tạo đề). */
  attributed: number;
  /** Có tham chiếu tới khoá nhưng khoá không còn chủ → giữ nguyên người upload. */
  courseWithoutOwner: number;
  /** Chưa ai tham chiếu → giữ nguyên (người upload hoặc chưa gán). */
  unreferenced: number;
  /** Dòng đã lấy ra nhưng chưa kịp xét vì hết thời gian; lượt sau xét trước. */
  remaining: number;
  /** true khi dừng sớm vì hết `budgetMs`. */
  timedOut: boolean;
}

export async function attributeStoredFiles(
  opts: {
    limit?: number;
    /**
     * Thời gian tối đa (ms) để BẮT ĐẦU xét dòng mới; dòng đang xét thì xét xong.
     * Không đặt ⇒ xét hết (script backfill). Cron đặt để trả lời trước khi
     * curl ở sidecar hết giờ.
     */
    budgetMs?: number;
    now?: () => number;
  } = {},
  db: PrismaClient = prisma,
): Promise<AttributionResult> {
  const now = opts.now ?? Date.now;
  const deadline = opts.budgetMs != null ? now() + opts.budgetMs : null;
  const rows = await db.storedFile.findMany({
    where: {
      deletedAt: null,
      kind: { in: REFERABLE },
      // Đã gán theo tham chiếu thì thôi; "uploader"/null là gán tạm.
      OR: [{ attribution: null }, { attribution: "uploader" }],
    },
    select: { id: true, key: true, kind: true },
    take: opts.limit ?? 5000,
    // Xếp theo lần chạm gần nhất (`attributedAt`: lúc ghi sổ hoặc lần xét
    // trước), cũ nhất trước, null trước hết. Dòng vô chủ được đóng dấu lại mỗi
    // lần xét nên xuống cuối hàng, không chặn mãi các dòng mới hơn.
    orderBy: [{ attributedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
  });

  const result: AttributionResult = {
    scanned: rows.length,
    processed: 0,
    attributed: 0,
    courseWithoutOwner: 0,
    unreferenced: 0,
    remaining: 0,
    timedOut: false,
  };
  const ownerCache = new Map<string, string | null>();

  for (const row of rows) {
    if (deadline != null && now() >= deadline) {
      result.timedOut = true;
      break;
    }
    result.processed++;
    const leaf = row.key.slice(row.key.lastIndexOf("/") + 1);
    const ref = await findReference(db, row.kind as StoredFileKind, leaf);
    if (!ref) {
      result.unreferenced++;
      // Giữ nguyên cách gán tạm; chỉ ghi lại đã xét để lượt sau tới dòng khác.
      await db.storedFile.update({ where: { id: row.id }, data: { attributedAt: new Date() } });
      continue;
    }
    let billed = ref.billedUserId;
    if (!billed && ref.courseId) {
      if (!ownerCache.has(ref.courseId)) {
        ownerCache.set(ref.courseId, await resolveCourseOwner(ref.courseId, db));
      }
      billed = ownerCache.get(ref.courseId) ?? null;
    }
    if (!billed) {
      result.courseWithoutOwner++;
      // Vẫn ghi lại khoá, để báo cáo theo khoá đúng.
      await db.storedFile.update({
        where: { id: row.id },
        data: { courseId: ref.courseId, attributedAt: new Date() },
      });
      continue;
    }
    await db.storedFile.update({
      where: { id: row.id },
      data: {
        billedUserId: billed,
        courseId: ref.courseId,
        attribution: `reference:${ref.source}`,
        attributedAt: new Date(),
      },
    });
    result.attributed++;
  }
  result.remaining = result.scanned - result.processed;
  return result;
}
