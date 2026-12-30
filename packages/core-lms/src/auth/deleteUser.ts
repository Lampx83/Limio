import { Prisma, prisma } from "@feedbackme/db";
import { listeningAudioKeys } from "../courses/listening/service";
import { logAudit } from "./audit";
import type { DbClient } from "./tokens";

/**
 * Xoá user = ẨN DANH HOÁ, không DELETE row.
 *
 * `User` được ~48 bảng cascade, trong đó có `LearningEvent` (append-only) —
 * xoá cứng sẽ mất lịch sử điểm/lượt thi và phá thống kê khoá học. Thay vào đó
 * gỡ toàn bộ dữ liệu định danh, giữ row + dữ liệu học dưới dạng ẩn danh.
 *
 * Không thêm cột schema: user đã xoá nhận diện qua email giả có đuôi
 * `@deleted.invalid` (TLD `.invalid` được RFC 2606 đảm bảo không bao giờ tồn
 * tại nên không thể trùng email thật hay nhận thư).
 */
export const DELETED_EMAIL_DOMAIN = "deleted.invalid";
export const DELETED_DISPLAY_NAME = "Người dùng đã xoá";

export function isDeletedUserEmail(email: string): boolean {
  return email.endsWith(`@${DELETED_EMAIL_DOMAIN}`);
}

export interface DeleteUserBlocker {
  kind: "course_owner" | "exam_round_admin";
  id: string;
  title: string;
}

export class DeleteUserError extends Error {
  constructor(
    public readonly code:
      | "user_not_found"
      | "already_deleted"
      | "cannot_delete_self"
      | "has_ownership",
    public readonly blockers: DeleteUserBlocker[] = [],
  ) {
    super(code);
  }
}

/** Khoá học / đợt thi mà user đang phụ trách — phải chuyển quyền trước khi xoá. */
export async function findDeleteBlockers(
  userId: string,
  db: DbClient = prisma,
): Promise<DeleteUserBlocker[]> {
  const [courses, rounds] = await Promise.all([
    db.courseInstructor.findMany({
      where: { userId, role: "owner" },
      select: { course: { select: { id: true, title: true } } },
    }),
    db.examRoundAdmin.findMany({
      where: { userId },
      select: { round: { select: { id: true, title: true } } },
    }),
  ]);
  return [
    ...courses.map((c) => ({
      kind: "course_owner" as const,
      id: c.course.id,
      title: c.course.title,
    })),
    ...rounds.map((r) => ({
      kind: "exam_round_admin" as const,
      id: r.round.id,
      title: r.round.title,
    })),
  ];
}

/**
 * Chỉ admin nền tảng được gọi (caller — route — phải requireAdmin). Idempotent
 * ở mức từ chối: user đã xoá → `already_deleted`.
 */
export async function deleteUser(
  actorUserId: string,
  targetUserId: string,
  db: typeof prisma = prisma,
): Promise<{ removedFiles: string[] }> {
  if (actorUserId === targetUserId) throw new DeleteUserError("cannot_delete_self");

  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, email: true, displayName: true },
    });
    if (!user) throw new DeleteUserError("user_not_found");
    if (isDeletedUserEmail(user.email)) throw new DeleteUserError("already_deleted");

    const blockers = await findDeleteBlockers(targetUserId, tx);
    if (blockers.length > 0) throw new DeleteUserError("has_ownership", blockers);

    // Định danh & đường vào tài khoản.
    await tx.authProvider.deleteMany({ where: { userId: targetUserId } });
    await tx.verificationToken.deleteMany({ where: { userId: targetUserId } });
    await tx.userRole.deleteMany({ where: { userId: targetUserId } });
    await tx.courseInstructor.deleteMany({ where: { userId: targetUserId } });
    // Ghi chú cá nhân — nội dung riêng tư, không có giá trị thống kê.
    await tx.note.deleteMany({ where: { userId: targetUserId } });
    // LANG G6 — góp ý bài viết do AI chứa trích đoạn bài viết riêng của học viên (đã gửi tới nhà cung cấp
    // AI): nội dung riêng tư, không có giá trị thống kê sau khi ẩn danh, nên xoá hẳn như ghi chú.
    await tx.writingFeedback.deleteMany({ where: { userId: targetUserId } });
    // Chấm bài tập bằng AI hàng loạt — gợi ý điểm/nhận xét AI soạn về bài nộp của người này (học viên) và các lô do
    // người này bấm chạy (giảng viên). Bài nộp được giữ ẩn danh nên gợi ý đi kèm phải xoá hẳn.
    await tx.assignmentAiGradeSuggestion.deleteMany({ where: { submission: { userId: targetUserId } } });
    await tx.assignmentAiGradeBatch.deleteMany({ where: { startedById: targetUserId } });
    // Chấm vấn đáp bằng AI hàng loạt — các lô do người này bấm chạy (đề xuất nằm ở OralExamEvaluation, đã theo lượt thi).
    await tx.oralAiGradeBatch.deleteMany({ where: { startedById: targetUserId } });
    // Chấm câu tự luận trong đề thi bằng AI hàng loạt — đề xuất điểm/lý do AI soạn về bài làm của người này (sinh viên)
    // và các lô do người này bấm chạy (giảng viên). Bài làm được giữ ẩn danh nên đề xuất đi kèm phải xoá hẳn.
    await tx.examAnswerAiSuggestion.deleteMany({ where: { answer: { attempt: { userId: targetUserId } } } });
    await tx.examAiGradeBatch.deleteMany({ where: { startedById: targetUserId } });
    // LANG G7 — bài nói: file ghi âm là lời nói riêng của học viên. Bản chữ + góp ý xoá hẳn; liên kết file
    // trên bài nộp được gỡ và TÊN FILE trả về cho tầng gọi (kho file thuộc apps/web) để xoá khỏi kho.
    await tx.speakingFeedback.deleteMany({ where: { userId: targetUserId } });
    await tx.submissionTranscript.deleteMany({ where: { userId: targetUserId } });
    const audioSubs = await tx.assignmentSubmission.findMany({
      where: { userId: targetUserId, attachmentUrl: { not: null }, assignment: { responseFormat: "audio" } },
      select: { id: true, attachmentUrl: true },
    });
    const removedFiles: string[] = [];
    for (const s of audioSubs) {
      const m = /\/api\/assignment-media\/([A-Za-z0-9._-]+)$/.exec(s.attachmentUrl ?? "");
      // Bài nộp nhóm: các thành viên khác trỏ cùng một tệp — chỉ gỡ liên kết của
      // người bị xoá, KHÔNG xoá tệp khỏi kho khi người khác còn dùng.
      const sharedWithOthers =
        (await tx.assignmentSubmission.count({
          where: { attachmentUrl: s.attachmentUrl, userId: { not: targetUserId } },
        })) > 0;
      if (m && !sharedWithOthers) removedFiles.push(m[1]!);
      await tx.assignmentSubmission.update({ where: { id: s.id }, data: { attachmentUrl: null } });
    }
    // Bài luyện nhúng — câu mở trả lời bằng giọng nói: file ghi âm là lời nói riêng của học viên, góp ý AI chứa trích đoạn bài
    // làm. Gỡ liên kết + góp ý và trả KHOÁ file (khác tên file bài nộp ở trên: dạng `practice-answers/<sessionId>/<tên>`, ở kho
    // private) cho tầng gọi xoá khỏi kho. Chữ trả lời của buổi luyện vẫn giữ ở dạng ẩn danh như các bài làm khác.
    const voiceAnswers = await tx.examPracticeAnswer.findMany({
      where: { session: { userId: targetUserId }, OR: [{ audioKey: { not: null } }, { aiFeedback: { not: Prisma.DbNull } }] },
      select: { id: true, audioKey: true },
    });
    for (const a of voiceAnswers) {
      if (a.audioKey) removedFiles.push(a.audioKey);
      await tx.examPracticeAnswer.update({
        where: { id: a.id },
        data: { audioKey: null, audioMeta: Prisma.DbNull, aiFeedback: Prisma.DbNull, aiFeedbackHash: null, aiFeedbackAt: null },
      });
    }
    // A2 Listening Practice — hai phiếu tự đánh giá, bài làm và gợi ý chiến lược là hồ sơ học riêng tư: xoá hẳn, kèm bản ghi shadowing (khoá
    // `practice-answers/<bài làm>/<tên>`) và bản sao lời gợi ý ở FeedbackDelivery.
    const listening = await tx.listeningProgress.findMany({ where: { userId: targetUserId }, select: { work: true, advice: { select: { feedbackDeliveryId: true } } } });
    for (const p of listening) removedFiles.push(...listeningAudioKeys(p.work));
    await tx.feedbackDelivery.deleteMany({ where: { id: { in: listening.flatMap((p) => p.advice.flatMap((x) => (x.feedbackDeliveryId ? [x.feedbackDeliveryId] : []))) } } });
    await tx.listeningProgress.deleteMany({ where: { userId: targetUserId } });
    await tx.coursePlacementRetake.deleteMany({ where: { userId: targetUserId } });
    // CENTER C4/C6 — mục tiêu học tập, nhận xét sau buổi (kể cả nháp) và tình trạng gửi email: nội dung chữ riêng tư về
    // học viên, không có giá trị thống kê sau khi ẩn danh nên xoá hẳn. Ghi chú của giáo viên trong điểm danh (C2) cũng
    // vậy; trạng thái có mặt/vắng được giữ lại ở dạng ẩn danh cho thống kê chuyên cần.
    await tx.learnerGoal.deleteMany({ where: { userId: targetUserId } });
    await tx.meetingStudentNote.deleteMany({ where: { userId: targetUserId } });
    await tx.meetingSummaryDelivery.deleteMany({ where: { userId: targetUserId } });
    await tx.studentAttendance.updateMany({ where: { userId: targetUserId, note: { not: null } }, data: { note: null } });
    // CENTER.C2-QR — lượt làm (kèm câu trả lời), mã máy đã băm và lần bị chặn vì dùng chung máy gắn danh tính: xoá hẳn.
    await tx.qrAttendanceAttempt.deleteMany({ where: { userId: targetUserId } });
    await tx.qrAttendanceDevice.deleteMany({ where: { userId: targetUserId } });
    await tx.qrAttendanceDeviceBlock.deleteMany({ where: { OR: [{ userId: targetUserId }, { ownerUserId: targetUserId }] } });
    // A8 — e-portfolio là trang trưng bày gắn danh tính; ẩn danh hoá mà giữ
    // lại thì /p/<slug> vẫn sống. Item cascade theo Portfolio.
    await tx.portfolio.deleteMany({ where: { userId: targetUserId } });
    // Gói tài khoản — thuê bao cá nhân gắn danh tính; xoá user ở đây chỉ ẩn danh hoá nên cascade FK không chạy.
    // Thuê bao của tổ chức (userId rỗng) không bị đụng.
    await tx.subscription.deleteMany({ where: { userId: targetUserId } });

    await tx.user.update({
      where: { id: targetUserId },
      data: {
        email: `deleted-${targetUserId}@${DELETED_EMAIL_DOMAIN}`,
        displayName: DELETED_DISPLAY_NAME,
        avatarUrl: null,
        passwordHash: null,
        emailVerifiedAt: null,
        leaderboardOptOut: true,
      },
    });

    // Không lưu email/tên gốc trong audit — mục đích xoá chính là gỡ chúng.
    await logAudit(
      {
        action: "user.deleted",
        actorUserId,
        targetUserId,
        payload: { mode: "anonymized", removedAudioFiles: removedFiles.length },
      },
      tx,
    );
    return { removedFiles };
  });
}
