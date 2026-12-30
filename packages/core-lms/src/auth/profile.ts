import { z } from "zod";
import { prisma, type Prisma } from "@feedbackme/db";
import type { DbClient } from "./tokens";

// Accept either an absolute https?: URL or an internal relative path
// (e.g. "/api/avatars/abc.jpg" produced by the avatar upload route).
const AvatarUrl = z
  .string()
  .max(500)
  .refine(
    (s) =>
      s.startsWith("/") ||
      /^https?:\/\//i.test(s),
    { message: "must be absolute URL or internal path" },
  );

export const ProfileUpdateInput = z.object({
  displayName: z.string().min(1).max(80).trim().optional(),
  avatarUrl: AvatarUrl.optional().nullable(),
  // Mã số sinh viên tự khai; chuỗi rỗng = xoá (lưu null).
  studentCode: z
    .string()
    .trim()
    .max(32)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional(),
  locale: z.string().min(2).max(10).optional(),
  timezone: z.string().min(1).max(64).optional(),
  // Phase 1 C5 — opt out of public course leaderboards (spec §5.5).
  leaderboardOptOut: z.boolean().optional(),
});

export class ProfileError extends Error {
  constructor(public readonly code: "validation_failed") {
    super(code);
  }
}

export async function updateProfile(
  userId: string,
  rawInput: unknown,
  db: DbClient = prisma,
): Promise<void> {
  const parsed = ProfileUpdateInput.safeParse(rawInput);
  if (!parsed.success) throw new ProfileError("validation_failed");

  // Drop undefined keys so unspecified fields don't get reset to null.
  const data = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined),
  );
  if (Object.keys(data).length === 0) return;

  await db.user.update({ where: { id: userId }, data });
}

const EXPORT_SELECT = {
      id: true,
      email: true,
      emailVerifiedAt: true,
      displayName: true,
      avatarUrl: true,
      studentCode: true,
      locale: true,
      timezone: true,
      createdAt: true,
      updatedAt: true,
      authProviders: { select: { id: true, provider: true, createdAt: true } },
      userRoles: {
        select: {
          id: true,
          courseId: true,
          grantedAt: true,
          role: { select: { name: true } },
        },
      },
      enrollments: true,
      // LANG G3 — mức nắm vững (BKT) của chính người dùng theo từng chủ đề: dữ liệu
      // học tập nhạy cảm (§5 nguyên tắc 4) và là nền của hồ sơ 4 kỹ năng. Trước đây
      // bản xuất bỏ sót nó.
      skillStates: {
        select: {
          masteryProbability: true,
          attempts: true,
          correctCount: true,
          lastUpdatedAt: true,
          skill: { select: { code: true, name: true } },
        },
        orderBy: { lastUpdatedAt: "asc" },
      },
      // LANG G4 — lịch ôn flashcard (lần ôn, độ dễ, hạn kế tiếp) của chính người dùng.
      flashcardStates: {
        select: {
          itemId: true,
          easeFactor: true,
          intervalDays: true,
          repetitions: true,
          lapses: true,
          dueAt: true,
          introducedAt: true,
          lastReviewedAt: true,
          lastRating: true,
          course: { select: { slug: true } },
        },
        orderBy: { introducedAt: "asc" },
      },
      // Ôn lại câu làm sai — lịch ôn (lần ôn, độ dễ, hạn kế tiếp) của chính người dùng; không mang câu trả lời.
      questionReviewStates: {
        select: {
          questionId: true,
          easeFactor: true,
          intervalDays: true,
          repetitions: true,
          lapses: true,
          dueAt: true,
          introducedAt: true,
          lastReviewedAt: true,
          lastCorrect: true,
          course: { select: { slug: true } },
        },
        orderBy: { introducedAt: "asc" },
      },
      // LANG G6 — góp ý bài viết do AI sinh cho chính người dùng (kèm trích đoạn bài viết của họ): dữ liệu
      // học tập riêng tư gửi tới nhà cung cấp AI, nên phải nằm trong bản xuất.
      writingFeedbacksReceived: {
        select: {
          id: true,
          courseId: true,
          status: true,
          model: true,
          body: true,
          generatedAt: true,
          reviewedAt: true,
          reviewerNote: true,
        },
        orderBy: { generatedAt: "asc" },
      },
      // Gợi ý điểm của AI (chấm hàng loạt) về bài nộp của chính người dùng: điểm + nhận xét AI soạn cho giảng viên,
      // chưa chắc là điểm chốt. Chỉ liệt kê bài có gợi ý — nội dung bài nộp không nằm trong khối này.
      assignmentSubmissions: {
        where: { aiGradeSuggestion: { isNot: null } },
        select: {
          id: true,
          assignmentId: true,
          aiGradeSuggestion: { select: { score: true, feedback: true, rationale: true, criteria: true, createdAt: true } },
        },
        orderBy: { submittedAt: "asc" },
      },
      // LANG G7 — lời nói của người dùng đã được máy chuyển thành chữ (kèm link file ghi âm) và góp ý bài nói.
      submissionTranscripts: {
        select: { id: true, courseId: true, submissionId: true, audioUrl: true, language: true, text: true, durationSec: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
      speakingFeedbacksReceived: {
        select: {
          id: true,
          courseId: true,
          status: true,
          model: true,
          body: true,
          generatedAt: true,
          reviewedAt: true,
          reviewerNote: true,
        },
        orderBy: { generatedAt: "asc" },
      },
      // A2 Listening Practice: hai phiếu, bài làm (kèm khoá bản ghi shadowing) và gợi ý đã nhận.
      listeningProgress: {
        select: {
          contentItemId: true, lessonId: true, pre: true, preSubmittedAt: true, preTip: true, work: true, post: true, postSubmittedAt: true,
          advice: { select: { strategies: true, body: true, createdAt: true }, orderBy: { createdAt: "asc" } },
        },
      },
      // Bài luyện nhúng — câu trả lời, góp ý AI và tên tệp ghi âm (khoá ở kho private) của chính người dùng.
      examPracticeSessions: {
        select: {
          id: true,
          examId: true,
          status: true,
          startedAt: true,
          completedAt: true,
          answers: {
            select: { questionId: true, answerJson: true, isCorrect: true, score: true, aiFeedback: true, aiFeedbackAt: true, audioKey: true, audioMeta: true, updatedAt: true },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { startedAt: "asc" },
      },
      verificationTokens: { select: { id: true, purpose: true, createdAt: true, consumedAt: true } },
      portfolio: {
        select: {
          slug: true,
          isPublic: true,
          headline: true,
          about: true,
          createdAt: true,
          updatedAt: true,
          items: { select: { submissionId: true, note: true, createdAt: true } },
          courses: { select: { certificateId: true, createdAt: true } },
        },
      },
      // CENTER C5 — các buổi chính người này đã bắt đầu để đối chiếu lịch dạy (kèm lý do nếu quản trị sửa sau).
      teacherCheckIns: {
        select: {
          checkedInAt: true,
          checkedOutAt: true,
          method: true,
          editReason: true,
          meeting: { select: { startsAt: true, seq: true, section: { select: { name: true, course: { select: { slug: true, title: true } } } } } },
        },
        orderBy: { checkedInAt: "asc" },
      },
      // CENTER C6 — mục tiêu học tập (mọi trạng thái, kèm người đặt). Lịch sử thay đổi có trong bản xuất hoạt động (goal.*).
      learnerGoals: {
        select: { courseId: true, framework: true, targetLevel: true, targetDate: true, hoursPerWeek: true, status: true, setById: true, createdAt: true, updatedAt: true },
        orderBy: { createdAt: "asc" },
      },
      // CENTER C4 — nhận xét giáo viên đã GỬI cho chính người này (nháp nội bộ chưa tới học viên thì không có) và tình trạng
      // gửi email tổng kết.
      meetingNotes: {
        where: { status: "sent" },
        select: {
          body: true,
          status: true,
          sentAt: true,
          correctionOfId: true,
          meeting: { select: { startsAt: true, seq: true, section: { select: { name: true, course: { select: { slug: true, title: true } } } } } },
        },
        orderBy: { sentAt: "asc" },
      },
      meetingSummaryDeliveries: {
        select: { status: true, sentAt: true, meeting: { select: { startsAt: true, seq: true, section: { select: { name: true } } } } },
        orderBy: { updatedAt: "asc" },
      },
      // CENTER C2 — điểm danh các buổi học của chính người này (kèm ghi chú của giáo viên).
      studentAttendances: {
        select: {
          status: true,
          method: true,
          note: true,
          markedAt: true,
          meeting: { select: { startsAt: true, seq: true, section: { select: { name: true, course: { select: { slug: true, title: true } } } } } },
        },
        orderBy: { markedAt: "asc" },
      },
      // CENTER.C2-QR — lượt điểm danh bằng QR và lần bị chặn vì dùng chung máy; không mang mã máy hay tên người khác.
      qrAttempts: {
        select: {
          startedAt: true,
          submittedAt: true,
          correctCount: true,
          passed: true,
          session: { select: { meeting: { select: { startsAt: true, seq: true, section: { select: { name: true, course: { select: { slug: true, title: true } } } } } } } },
        },
        orderBy: { startedAt: "asc" },
      },
      qrBlocks: {
        select: {
          createdAt: true,
          session: { select: { meeting: { select: { startsAt: true, seq: true, section: { select: { name: true, course: { select: { slug: true, title: true } } } } } } } },
        },
        orderBy: { createdAt: "asc" },
      },
      // Nộp theo nhóm — nhóm đang tham gia trong từng khoá. Lịch sử vào/rời nằm
      // trong LearningEvent (course.team.*), đã có ở bản xuất hoạt động.
      courseTeamMemberships: {
        select: {
          joinedAt: true,
          team: { select: { name: true, course: { select: { slug: true, title: true } } } },
        },
      },
      // Gói tài khoản — chỉ thuê bao CÁ NHÂN của chính người này (thuê bao tổ chức không có userId nên không lọt vào);
      // không mang người cấp, ghi chú nội bộ hay mã đơn.
      subscriptions: {
        select: { source: true, startsAt: true, endsAt: true, cancelledAt: true, plan: { select: { key: true } } },
        orderBy: { startsAt: "asc" },
      },
      // Đơn mua gói tài khoản của chính người này (mốc 3): số tiền đã khoá lúc tạo đơn, không mã giao dịch cổng.
      orders: {
        where: { planPriceId: { not: null } },
        select: {
          id: true,
          status: true,
          amountCents: true,
          createdAt: true,
          paidAt: true,
          planPrice: { select: { period: true, plan: { select: { key: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
} satisfies Prisma.UserSelect;

type ExportedProfileRaw = Prisma.UserGetPayload<{ select: typeof EXPORT_SELECT }>;
type QrMeetingRef = ExportedProfileRaw["qrAttempts"][number]["session"]["meeting"];
export type ExportedProfile = Omit<ExportedProfileRaw, "subscriptions" | "orders" | "qrAttempts" | "qrBlocks"> & {
  qrAttendanceAttempts: Array<Omit<ExportedProfileRaw["qrAttempts"][number], "session"> & { meeting: QrMeetingRef }>;
  qrAttendanceDeviceBlocks: Array<{ createdAt: Date; meeting: QrMeetingRef }>;
  subscriptions: { planKey: string; source: string; startsAt: Date; endsAt: Date; cancelledAt: Date | null }[];
  planOrders: {
    id: string;
    planKey: string | null;
    period: string | null;
    amountVnd: number;
    status: string;
    createdAt: Date;
    paidAt: Date | null;
  }[];
};

/** Foundational GDPR export — all data tied to the user, in JSON. Never includes passwordHash. */
export async function exportProfile(userId: string, db: DbClient = prisma): Promise<ExportedProfile> {
  const { subscriptions, orders, qrAttempts, qrBlocks, ...rest } = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: EXPORT_SELECT,
  });
  return {
    ...rest,
    qrAttendanceAttempts: qrAttempts.map(({ session, ...a }) => ({ ...a, meeting: session.meeting })),
    qrAttendanceDeviceBlocks: qrBlocks.map(({ session, ...b }) => ({ ...b, meeting: session.meeting })),
    subscriptions: subscriptions.map(({ plan, ...s }) => ({ planKey: plan.key, ...s })),
    planOrders: orders.map((o) => ({
      id: o.id,
      planKey: o.planPrice?.plan.key ?? null,
      period: o.planPrice?.period ?? null,
      amountVnd: o.amountCents,
      status: o.status,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
    })),
  };
}
