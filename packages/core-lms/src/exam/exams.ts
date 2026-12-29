import { z } from "zod";
import { ExamStatus, prisma, type PrismaClient } from "@feedbackme/db";
import { LearningEventType } from "@feedbackme/shared-types";
import { assertCanEditCourse, assertCanEditExam, CourseAuthzError } from "../courses/authz";
import { isInstructor } from "../auth/roles";
import { emitEvent } from "../learning/events";
import { ExamError } from "./types";
import { assertLegacyOralEnabled } from "./legacy-oral-switch";
import { validateMockExamForPublish } from "./mock-sections";
import { importPreviewToExam } from "./blueprint";
import { WizardConfigShape, type WizardConfigT, assembleWizardPool } from "./wizard";

const examAttemptPolicy = z.enum(["single", "multi"]);
const examGradingMode = z.enum(["auto", "manual", "hybrid"]);
const examProctoringLevel = z.enum(["none", "basic", "strict"]);
const MAX_ATTEMPTS = z.number().int().min(2).max(10);

export const CreateExamInput = z
  .object({
    title: z.string().min(1).max(200).trim(),
    // A6.6 (UI) — với kind=oral, đây CŨNG là nội dung hiện ở panel phòng vấn
    // đáp (richtext, có thể chèn ảnh) — cần trần cao hơn mô tả thuần chữ.
    description: z.string().max(20_000).optional(),
    durationMin: z.number().int().positive().max(24 * 60),
    // DI SẢN — không còn được dùng để chặn ai (ca thi là tầng duy nhất quyết
    // định giờ mở/đóng). Giữ lại vì cột còn NOT NULL trong DB; sẽ xoá ở đợt
    // migration riêng. Bỏ trống thì điền khung rất rộng.
    openAt: z.coerce.date().optional(),
    closeAt: z.coerce.date().optional(),
    // LANG G5 — đề thi thử: giờ riêng từng phần, làm lần lượt, không quay lại.
    mockMode: z.boolean().optional(),
    attemptPolicy: examAttemptPolicy.optional(),
    // Số lượt tối đa mỗi người khi attemptPolicy=multi (chỉ vấn đáp AI).
    maxAttempts: MAX_ATTEMPTS.optional(),
    gradingMode: examGradingMode.optional(),
    proctoringLevel: examProctoringLevel.optional(),
    shuffleQuestions: z.boolean().optional(),
    shuffleOptions: z.boolean().optional(),
    showResultsAfterSubmit: z.boolean().optional(),
    purpose: z.enum(["assessment", "field_test", "survey"]).optional(),
    // A6.1 — Vấn đáp AI. Bất biến sau khi tạo — đổi kind = tạo Exam mới.
    kind: z.enum(["written", "oral"]).optional(),
    // A6.6 — chỉ có ý nghĩa khi kind=oral.
    answerMode: z.enum(["text", "voice"]).optional(),
    // A6.3/A6.6 — chỉ có ý nghĩa khi kind=oral. Bất biến sau khi tạo.
    language: z.enum(["vi", "en", "zh"]).optional(),
    // A6.3 — chèn vào system prompt của AI giám khảo mỗi lượt hỏi. Text
    // thuần, không hiện cho SV.
    examinerInstructions: z.string().max(5_000).optional(),
    // A6.7 — bật pha khởi động (chào + làm quen, chưa hỏi kiến thức) trước câu hỏi đầu tiên.
    oralWarmup: z.boolean().optional(),
    // A6.8 — cách AI phản hồi trong buổi (exam = trung lập, coaching = nhận xét ngắn sau mỗi câu) và
    // có thêm "Nhìn lại buổi vấn đáp" (không điểm số) trong lời kết hay không.
    oralFeedbackMode: z.enum(["exam", "coaching"]).optional(),
    oralClosingSummary: z.boolean().optional(),
    // A6.4 — rubric GV tự gõ/sửa, dùng khi AI đề xuất điểm sau buổi thi.
    oralRubricText: z.string().max(20_000).optional(),
  })
  .refine((d) => !d.openAt || !d.closeAt || d.openAt < d.closeAt, {
    message: "openAt must be before closeAt",
    path: ["closeAt"],
  });

/** Fields editable in any status (metadata + closeAt extension only after publish). */
export const UpdateExamInput = z
  .object({
    title: z.string().min(1).max(200).trim().optional(),
    description: z.string().max(20_000).optional(),
    durationMin: z.number().int().positive().max(24 * 60).optional(),
    openAt: z.coerce.date().optional(),
    closeAt: z.coerce.date().optional(),
    mockMode: z.boolean().optional(),
    // LANG G5c — công tắc "Cho thi thử": tắt thì học viên không bắt đầu được lượt MỚI.
    allowMock: z.boolean().optional(),
    // LANG G5e — công tắc "Cho luyện đề".
    allowPractice: z.boolean().optional(),
    attemptPolicy: examAttemptPolicy.optional(),
    maxAttempts: MAX_ATTEMPTS.optional(),
    gradingMode: examGradingMode.optional(),
    proctoringLevel: examProctoringLevel.optional(),
    shuffleQuestions: z.boolean().optional(),
    shuffleOptions: z.boolean().optional(),
    showResultsAfterSubmit: z.boolean().optional(),
    purpose: z.enum(["assessment", "field_test", "survey"]).optional(),
    // A6.6 — chỉ có ý nghĩa khi kind=oral. Đổi được cho tới khi có lượt thi (xem `allowed` bên dưới:
    // đổi cách trả lời/ngôn ngữ giữa chừng sẽ làm các lượt thi không cùng điều kiện).
    answerMode: z.enum(["text", "voice"]).optional(),
    language: z.enum(["vi", "en", "zh"]).optional(),
    examinerInstructions: z.string().max(5_000).optional(),
    // A6.7 — đổi được tới khi có lượt thi (không nằm trong `allowed` bên dưới): bật/tắt khởi động giữa
    // chừng làm các lượt thi không cùng điều kiện.
    oralWarmup: z.boolean().optional(),
    // A6.8 — như trên; đổi giữa chừng làm các lượt thi không cùng điều kiện nên cũng khoá khi đã có lượt thi.
    oralFeedbackMode: z.enum(["exam", "coaching"]).optional(),
    oralClosingSummary: z.boolean().optional(),
    // A6.4 — sửa được bất cứ lúc nào kể cả sau publish/có lượt thi (không
    // ảnh hưởng câu hỏi SV nhận lúc thi, chỉ ảnh hưởng cách AI chấm sau đó)
    // — cùng nhóm với title/description/closeAt trong `allowed` bên dưới.
    oralRubricText: z.string().max(20_000).optional(),
  });

/**
 * A7.1.1 — Create exam in DRAFT status.
 *
 * `courseId: null` — đề độc lập, không gắn khoá học nào (vào bằng mã/link
 * mời — xem CLAUDE.md/plan "bỏ ràng buộc courseId"). Không cần quyền edit
 * trên course nào cả (không có course để xét) — chỉ cần user có role
 * instructor (hoặc admin) ở tầng platform, vì `createdById` sẽ là chủ sở
 * hữu DUY NHẤT của đề này (assertCanEditExam sau này chỉ cho đúng người
 * này sửa/chấm).
 */
export async function createExam(
  actorUserId: string,
  courseId: string | null,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<{ examId: string }> {
  if (courseId) {
    await assertCanEditCourse(actorUserId, courseId, db);
  } else if (!(await isInstructor(actorUserId, db))) {
    throw new CourseAuthzError("forbidden");
  }
  const parsed = CreateExamInput.safeParse(rawInput);
  if (!parsed.success) {
    throw new ExamError("validation_failed", parsed.error.flatten());
  }
  const d = parsed.data;
  if (d.kind === "oral") await assertLegacyOralEnabled(db);
  // Nhiều lượt chỉ có cho vấn đáp AI — thi viết (chấm tự động, xáo đề, mã thi…) vẫn 1 lượt.
  if (d.attemptPolicy === "multi" && d.kind !== "oral") {
    throw new ExamError("validation_failed", "attemptPolicy=multi chỉ áp dụng cho đề vấn đáp");
  }
  if (d.mockMode && d.kind === "oral") {
    throw new ExamError("validation_failed", "mockMode chỉ áp dụng cho đề viết");
  }
  if (d.purpose === "survey" && d.kind === "oral") {
    throw new ExamError("validation_failed", "survey_written_only");
  }
  const exam = await db.exam.create({
    data: {
      courseId,
      createdById: actorUserId,
      title: d.title,
      description: d.description ?? null,
      durationMin: d.durationMin,
      // Khung rộng khi không truyền: cột còn NOT NULL nhưng giá trị đã vô nghĩa.
      openAt: d.openAt ?? new Date(),
      closeAt: d.closeAt ?? new Date(Date.now() + 365 * 24 * 60 * 60_000),
      mockMode: d.mockMode ?? false,
      attemptPolicy: d.attemptPolicy ?? "single",
      ...(d.maxAttempts !== undefined ? { maxAttempts: d.maxAttempts } : {}),
      gradingMode: d.gradingMode ?? "hybrid",
      proctoringLevel: d.proctoringLevel ?? "none",
      shuffleQuestions: d.shuffleQuestions ?? true,
      shuffleOptions: d.shuffleOptions ?? true,
      // Đề thử nghiệm mặc định KHÔNG hiện đáp án: hiện là đốt câu hỏi, lớp sau
      // không thử nghiệm sạch được nữa. GV vẫn bật lại được nếu cố ý.
      showResultsAfterSubmit:
        d.showResultsAfterSubmit ?? (d.purpose === "field_test" ? false : true),
      purpose: d.purpose ?? "assessment",
      // Đề Khảo sát ghi đè các ô trên: thứ tự câu và lựa chọn là một phần của thang đo.
      ...(d.purpose === "survey" ? SURVEY_FIXED_SETTINGS : {}),
      kind: d.kind ?? "written",
      answerMode: d.answerMode ?? "text",
      language: d.language ?? "vi",
      examinerInstructions: d.examinerInstructions ?? null,
      oralWarmup: d.oralWarmup ?? false,
      oralFeedbackMode: d.oralFeedbackMode ?? "exam",
      oralClosingSummary: d.oralClosingSummary ?? false,
      oralRubricText: d.oralRubricText ?? null,
    },
    select: { id: true },
  });
  await emitEvent(
    actorUserId,
    LearningEventType.ExamCreated,
    { examId: exam.id, courseId },
    { courseId, eventKey: `exam.created:${exam.id}` },
    db,
  );
  return { examId: exam.id };
}

/**
 * A5.5 — Wizard input schema: exam metadata merged with wizard config.
 * `wizardConfig` is the 3-step payload (lessonIds, bloomMix, …).
 * Metadata fields have wizard-friendly defaults so the UI only needs to
 * collect title + schedule; the rest can be overridden in the full editor.
 */
export const CreateExamFromWizardInput = z.object({
  // Exam metadata (same shape as CreateExamInput)
  title: z.string().min(1).max(200).trim(),
  durationMin: z.number().int().positive().max(24 * 60),
  openAt: z.coerce.date(),
  closeAt: z.coerce.date(),
  showResultsAfterSubmit: z.boolean().optional(),
  // Wizard-specific fields (courseId comes from route param, not body)
  wizardConfig: WizardConfigShape.omit({ courseId: true }),
}).refine((d) => d.openAt < d.closeAt, {
  message: "openAt must be before closeAt",
  path: ["closeAt"],
});

/**
 * A5.5 — Create exam from wizard in DRAFT status.
 * Creates Exam + ExamWizardConfig + one ExamSection (random_from_bank,
 * per_attempt) whose poolFilter is bucket-assembled from the wizard config.
 * Also increments User.examsCreatedCount for the upgrade-banner counter.
 */
export async function createExamFromWizard(
  actorUserId: string,
  courseId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<{ examId: string; fallbackUsed: boolean }> {
  await assertCanEditCourse(actorUserId, courseId, db);
  const parsed = CreateExamFromWizardInput.safeParse(rawInput);
  if (!parsed.success) {
    throw new ExamError("validation_failed", parsed.error.flatten());
  }
  const { wizardConfig: wc, ...meta } = parsed.data;
  const fullConfig: WizardConfigT = { ...wc, courseId };

  const { poolFilter, fallbackUsed } = await assembleWizardPool(fullConfig, actorUserId, db);

  const exam = await db.exam.create({
    data: {
      courseId,
      createdById: actorUserId,
      title: meta.title,
      durationMin: meta.durationMin,
      openAt: meta.openAt,
      closeAt: meta.closeAt,
      // Wizard defaults: auto-grade friendly, shuffle always on.
      attemptPolicy: "single",
      gradingMode: "auto",
      proctoringLevel: "none",
      shuffleQuestions: true,
      shuffleOptions: true,
      showResultsAfterSubmit: meta.showResultsAfterSubmit ?? true,
      // 1:1 wizard config
      wizardConfig: {
        create: {
          lessonIds: fullConfig.lessonIds,
          questionCount: fullConfig.questionCount,
          bloomMix: fullConfig.bloomMix,
          difficultyProfile: fullConfig.difficultyProfile,
          distributionMode: fullConfig.distributionMode,
          sessionCount: fullConfig.sessionCount ?? null,
          autoEquating: fullConfig.autoEquating,
          createdMode: "basic",
        },
      },
      // Single random section — one pool, per-attempt sampling.
      sections: {
        create: {
          title: "Câu hỏi",
          orderIndex: 0,
          selectionMode: "random_from_bank",
          resolutionMode: "per_attempt",
          poolFilter: poolFilter as never,
        },
      },
    },
    select: { id: true, sections: { select: { id: true } } },
  });

  // Chốt ngay pool thành ExamQuestion cụ thể. Màn làm bài chỉ đọc ExamQuestion
  // (kết quả rút ngẫu nhiên per-attempt chưa được đọc ở đâu), nên một đề wizard
  // giữ nguyên section ngẫu nhiên sẽ rỗng với học viên — và publishExam từ chối
  // nó. Nếu chốt không được (ngân hàng hết câu...), đề vẫn ở nháp với section
  // chưa chốt để giảng viên xử lý, thay vì làm hỏng cả lần tạo.
  const sectionId = exam.sections[0]?.id;
  if (sectionId) {
    try {
      await importPreviewToExam(actorUserId, exam.id, sectionId, {}, db);
    } catch (e) {
      if (!(e instanceof ExamError)) throw e;
    }
  }

  // Increment counter for upgrade-banner (non-critical — ignore failure).
  await db.user.update({
    where: { id: actorUserId },
    data: { examsCreatedCount: { increment: 1 } },
  }).catch(() => undefined);

  await emitEvent(
    actorUserId,
    LearningEventType.ExamCreated,
    { examId: exam.id, courseId, source: "wizard" },
    { courseId, eventKey: `exam.created:${exam.id}` },
    db,
  );
  return { examId: exam.id, fallbackUsed };
}

/**
 * Đề Khảo sát (docs/tieu-chi/de-thi-khao-sat.md): không xáo (thứ tự lựa chọn 1–5 là
 * thang đo), không hiện kết quả, không giám sát toàn màn hình, không chấm tay.
 */
const SURVEY_FIXED_SETTINGS = {
  shuffleQuestions: false,
  shuffleOptions: false,
  showResultsAfterSubmit: false,
  proctoringLevel: "none",
  gradingMode: "auto",
  mockMode: false,
} as const;

async function loadExam(examId: string, db: PrismaClient) {
  const exam = await db.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      courseId: true,
      createdById: true,
      status: true,
      kind: true,
      purpose: true,
    },
  });
  if (!exam) throw new ExamError("exam_not_found");
  return exam;
}

/** A7.1.3 — When PUBLISHED, only metadata + closeAt are editable. */
export async function updateExam(
  actorUserId: string,
  examId: string,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<void> {
  const exam = await loadExam(examId, db);
  await assertCanEditExam(actorUserId, exam, db);
  const parsed = UpdateExamInput.safeParse(rawInput);
  if (!parsed.success) {
    throw new ExamError("validation_failed", parsed.error.flatten());
  }
  const data = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(data).length === 0) return;

  // Đổi sang hoặc ra khỏi Khảo sát khi đã có lượt làm: câu trả lời cũ thành vô nghĩa
  // (đáp án/điểm) — chặn ở mọi trạng thái đề, không chỉ khi đã xuất bản.
  const nextPurpose = (data.purpose as string | undefined) ?? exam.purpose;
  if (nextPurpose !== exam.purpose && (nextPurpose === "survey" || exam.purpose === "survey")) {
    if (exam.kind === "oral") throw new ExamError("validation_failed", "survey_written_only");
    const attempts = await db.examAttempt.count({ where: { examId } });
    if (attempts > 0) throw new ExamError("exam_has_attempts", { fields: ["purpose"] });
  }
  if (nextPurpose === "survey") Object.assign(data, SURVEY_FIXED_SETTINGS);

  if (exam.kind !== "oral" && data.attemptPolicy === "multi") {
    throw new ExamError("validation_failed", "attemptPolicy=multi chỉ áp dụng cho đề vấn đáp");
  }

  if (exam.kind === "oral" && data.mockMode === true) {
    throw new ExamError("validation_failed", "mockMode chỉ áp dụng cho đề viết");
  }

  // answerMode/language chỉ thuộc đề vấn đáp — đề viết không có khái niệm này.
  if (exam.kind !== "oral" && ("answerMode" in data || "language" in data)) {
    throw new ExamError("validation_failed", "answerMode/language chỉ áp dụng cho đề vấn đáp");
  }
  if (
    exam.kind !== "oral" &&
    ("oralWarmup" in data || "oralFeedbackMode" in data || "oralClosingSummary" in data)
  ) {
    throw new ExamError("validation_failed", "oralWarmup/oralFeedbackMode/oralClosingSummary chỉ áp dụng cho đề vấn đáp");
  }

  if (exam.status === "published") {
    const hasAttempts =
      (await db.examAttempt.count({ where: { examId } })) > 0;
    if (hasAttempts) {
      // Only title/description/closeAt allowed once attempts exist.
      // oralRubricText cũng được: chỉ ảnh hưởng cách CHẤM sau thi, không ảnh
      // hưởng câu hỏi SV nhận lúc thi nên không cần khoá theo tính công bằng.
      const allowed = new Set(["title", "description", "closeAt", "oralRubricText", "allowMock", "allowPractice"]);
      const rejected = Object.keys(data).filter((k) => !allowed.has(k));
      if (rejected.length > 0) {
        throw new ExamError("exam_has_attempts", { fields: rejected });
      }
    }
  }

  // Re-validate openAt < closeAt across merge of stored + patch.
  if (data.openAt || data.closeAt) {
    const current = await db.exam.findUniqueOrThrow({
      where: { id: examId },
      select: { openAt: true, closeAt: true },
    });
    const openAt = (data.openAt as Date | undefined) ?? current.openAt;
    const closeAt = (data.closeAt as Date | undefined) ?? current.closeAt;
    if (openAt >= closeAt) {
      throw new ExamError("validation_failed", "openAt must be before closeAt");
    }
  }

  await db.exam.update({ where: { id: examId }, data });
}

/** A7.1.2 — Publish-time validation. */
export async function publishExam(
  actorUserId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  const exam = await loadExam(examId, db);
  await assertCanEditExam(actorUserId, exam, db);
  if (exam.status !== "draft") {
    throw new ExamError("exam_not_draft");
  }

  const full = await db.exam.findUniqueOrThrow({
    where: { id: examId },
    select: {
      id: true,
      kind: true,
      openAt: true,
      closeAt: true,
      durationMin: true,
      passages: {
        select: {
          id: true,
          _count: { select: { questions: true } },
        },
      },
      questions: {
        select: {
          id: true,
          points: true,
        },
      },
      sections: {
        select: {
          id: true,
          title: true,
          selectionMode: true,
          poolFilter: true,
          _count: { select: { items: true } },
        },
      },
      oralMaterials: { select: { id: true } },
    },
  });

  const errors: string[] = [];
  if (full.openAt >= full.closeAt) errors.push("openAt must be before closeAt");
  if (full.durationMin <= 0) errors.push("durationMin must be positive");

  // A6.1 — Vấn đáp AI không có passage/question/blueprint — nội dung của nó là
  // OralExamMaterial. Điều kiện publish tương đương (§"exam has no content")
  // là có ít nhất 1 tài liệu, không phải có câu hỏi.
  let randomSections: typeof full.sections = [];
  let totalPoints = 0;
  if (full.kind === "oral") {
    if (full.oralMaterials.length === 0) {
      errors.push("oral exam has no material");
    }
  } else {
    // Section random_from_bank (blueprint hoặc instructor add tay) cũng là content
    // hợp lệ — không cần passage hay standalone question đi kèm.
    randomSections = full.sections.filter((s) => s.selectionMode === "random_from_bank");
    const hasContent =
      full.passages.length > 0 || full.questions.length > 0 || randomSections.length > 0;
    if (!hasContent) {
      errors.push("exam has no passages, standalone questions, or random sections");
    }
    // Section rút ngẫu nhiên CHƯA CHỐT không tới được thí sinh: màn làm bài chỉ
    // đọc ExamQuestion, còn kết quả rút (sectionMaterializations) chưa ai đọc lại.
    // Publish một đề như vậy = đề rỗng với học viên, nên bắt chốt trước.
    for (const s of randomSections) {
      errors.push(
        `Phần "${s.title}" đang để rút ngẫu nhiên nên chưa có câu hỏi cụ thể cho học viên. ` +
          `Vào tab Nội dung → mục "Các phần của đề" → bấm "Xem & chốt" rồi chốt câu vào đề trước khi publish.`,
      );
    }
    for (const p of full.passages) {
      if (p._count.questions === 0) {
        errors.push(`passage ${p.id} has no questions`);
      }
    }
    // Validate random_from_bank section có pool count > 0
    for (const s of randomSections) {
      const pf = s.poolFilter as { count?: number; pointsPerItem?: number } | null;
      if (!pf || typeof pf.count !== "number" || pf.count <= 0) {
        errors.push(`section ${s.id} có poolFilter rỗng hoặc count <= 0`);
      }
    }
    // totalPoints = standalone questions + ước lượng random sections (count × pointsPerItem || 1)
    const standalonePoints = full.questions.reduce((sum, q) => sum + q.points, 0);
    const randomPoints = randomSections.reduce((sum, s) => {
      const pf = s.poolFilter as { count?: number; pointsPerItem?: number } | null;
      const c = pf?.count ?? 0;
      const pp = pf?.pointsPerItem ?? 1;
      return sum + c * pp;
    }, 0);
    totalPoints = standalonePoints + randomPoints;
    // Phiếu Khảo sát không chấm: mọi câu bị ép 0 điểm (xem createExamQuestion).
    if (exam.purpose !== "survey" && totalPoints <= 0) errors.push("total points must be > 0");
  }

  // LANG G5a — đề thi thử: giờ từng phần là thứ quyết định thời lượng, nên bắt
  // đủ trước khi publish và chuẩn hoá Exam.durationMin = tổng giờ các phần.
  let mockTotalMin: number | null = null;
  if (full.kind !== "oral") {
    const mock = await validateMockExamForPublish(examId, db);
    errors.push(...mock.errors);
    mockTotalMin = mock.totalMinutes;
  }

  if (errors.length > 0) {
    throw new ExamError("exam_not_publishable", { errors });
  }

  await db.exam.update({
    where: { id: examId },
    data: {
      status: ExamStatus.published,
      publishedAt: new Date(),
      ...(mockTotalMin !== null ? { durationMin: mockTotalMin } : {}),
    },
  });

  // Publish chỉ làm đề SẴN SÀNG, không tự mở thi. Trước đây bước này dựng ngầm
  // một "Đợt thi tự động" + "Ca mặc định" — nguồn của hàng chục đợt rác lẫn vào
  // trang Đợt thi và tab Kỳ thi chính thức. Muốn cho thi thì giáo viên vào Tổ
  // chức thi chọn hình thức (link nhanh / thử nghiệm / kỳ thi chính thức). Đề
  // luyện thi (mockMode) không cần ca — xem assertEligibleForExam.

  await emitEvent(
    actorUserId,
    LearningEventType.ExamPublished,
    {
      examId,
      courseId: exam.courseId,
      questionCount: full.questions.length,
      totalPoints,
    },
    { courseId: exam.courseId, eventKey: `exam.published:${examId}` },
    db,
  );
}

export async function getExam(
  actorUserId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<ExamWithRelations> {
  const exam = await loadExam(examId, db);
  await assertCanEditExam(actorUserId, exam, db);
  return db.exam.findUniqueOrThrow({
    where: { id: examId },
    include: {
      passages: {
        orderBy: { orderIndex: "asc" },
        include: { skillTags: true },
      },
      questions: {
        orderBy: [{ orderInExam: "asc" }],
        include: {
          skillTags: true,
          // Join về bank để hiển thị `code` gốc (vd KNM-0042) ở tab Nội dung.
          // 1:1 FK trên unique index → cost ~negligible. Null nếu câu được tạo
          // tay (không phải copy từ bank).
          fromBank: {
            select: {
              bankQuestion: { select: { code: true, bankId: true } },
            },
          },
        },
      },
    },
  });
}

type ExamWithRelations = Awaited<ReturnType<PrismaClient["exam"]["findUniqueOrThrow"]>> & {
  passages: Array<
    Awaited<ReturnType<PrismaClient["examPassage"]["findUniqueOrThrow"]>> & {
      skillTags: Awaited<ReturnType<PrismaClient["examPassageSkillTag"]["findMany"]>>;
    }
  >;
  questions: Array<
    Awaited<ReturnType<PrismaClient["examQuestion"]["findUniqueOrThrow"]>> & {
      skillTags: Awaited<ReturnType<PrismaClient["examQuestionSkillTag"]["findMany"]>>;
      fromBank: {
        bankQuestion: { code: string | null; bankId: string };
      } | null;
    }
  >;
};

export async function listExamsForCourse(
  actorUserId: string,
  courseId: string,
  db: PrismaClient = prisma,
) {
  await assertCanEditCourse(actorUserId, courseId, db);
  return db.exam.findMany({
    where: { ownerContentItemId: null, courseId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      durationMin: true,
      openAt: true,
      closeAt: true,
      publishedAt: true,
      createdAt: true,
    },
  });
}

export async function deleteExam(
  actorUserId: string,
  examId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  const exam = await loadExam(examId, db);
  await assertCanEditExam(actorUserId, exam, db);
  // Vấn đáp AI (oral) không chặn xoá dù đã có SV trả lời — chỉ chặn đề thi
  // viết (kind=written). Lượt thi vấn đáp luôn gắn userId thật (không đi qua
  // ExamCandidate), nên xoá Exam chỉ cascade OralExamTurn/OralExamEvaluation
  // — không đụng LearningEvent (bảng đó chỉ cascade qua ExamCandidate, thứ
  // vấn đáp không dùng tới). FE tự xin xác nhận trước khi gọi API này.
  // Guard theo bài làm thật, KHÔNG theo status: đề archived vẫn có thể còn bài
  // làm, và xoá Exam cascade sạch candidate → attempt → LearningEvent.
  if (exam.kind !== "oral") {
    const hasAttempts =
      (await db.examAttempt.count({ where: { examId } })) > 0;
    if (hasAttempts) throw new ExamError("exam_has_attempts");
  }
  await db.exam.delete({ where: { id: examId } });
}
