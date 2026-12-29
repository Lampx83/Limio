import { afterAll, beforeEach } from "vitest";
import { prisma } from "@feedbackme/db";
import { RoleName } from "@feedbackme/shared-types";

async function cleanDb() {
  // Order respects FK constraints. AuditLog → VerificationToken → UserRole →
  // AuthProvider → LearningEvent → Quiz attempt chain → Course chain → User → Role.
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.aiCallLog.deleteMany(),
    prisma.dataQualityReport.deleteMany(),
    prisma.siteSetting.deleteMany(),
    // Sổ ghi dung lượng: không có FK nên không tự dọn theo User/Course.
    prisma.storedFile.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.note.deleteMany(),
    prisma.userBadge.deleteMany(),
    prisma.streakRecord.deleteMany(),
    prisma.xpTransaction.deleteMany(),
    prisma.userCourseProgress.deleteMany(),
    prisma.userRole.deleteMany(),
    prisma.authProvider.deleteMany(),
    prisma.learningEvent.deleteMany(),
    // Exam graph — children first (FK order); ExamAttempt cascades to ExamAnswer
    // and ExamIncident, ExamAnswer cascades to ExamGradeHistory, but cascade does
    // not extend through deleteMany so we sweep each explicitly.
    prisma.examGradeHistory.deleteMany(),
    prisma.examIncident.deleteMany(),
    prisma.examAnswer.deleteMany(),
    prisma.examAttempt.deleteMany(),
    prisma.examQuestionSkillTag.deleteMany(),
    prisma.examQuestion.deleteMany(),
    prisma.examPassageSkillTag.deleteMany(),
    prisma.examPassage.deleteMany(),
    prisma.examAsset.deleteMany(),
    prisma.exam.deleteMany(),
    // A5.3 — ExamRound is cross-course and independent of Exam, so clean it
    // here after Exam (which cascades ExamSchedule/Room/Candidate). Bridge
    // tables (ExamRoundCourse, ExamRoundAdmin) cascade from ExamRound.delete.
    prisma.examRound.deleteMany(),
    prisma.answerResponse.deleteMany(),
    prisma.quizAttempt.deleteMany(),
    prisma.questionOption.deleteMany(),
    prisma.questionSkillTag.deleteMany(),
    prisma.quizQuestion.deleteMany(),
    prisma.quiz.deleteMany(),
    prisma.contentSkillMapping.deleteMany(),
    prisma.contentItem.deleteMany(),
    prisma.lesson.deleteMany(),
    prisma.module.deleteMany(),
    prisma.courseInstructor.deleteMany(),
    prisma.enrollment.deleteMany(),
    // CatalogSectionCourse cascades from either side, but a section with 0
    // courses has no Course FK to cascade from — must clear it explicitly.
    prisma.catalogSection.deleteMany(),
    prisma.bankTransaction.deleteMany(), // nhật ký giao dịch ngân hàng (không có khoá ngoại nên không bị xoá theo đơn)
    prisma.courseBundle.deleteMany(), // combo (không bị xoá theo khoá: chỉ các dòng khoá-trong-combo đi theo)
    prisma.subscription.deleteMany(), // gói tài khoản: trước đơn/người dùng/tổ chức
    prisma.course.deleteMany(),
    prisma.planPrice.deleteMany(),
    prisma.plan.deleteMany(),
    prisma.skillPrerequisite.deleteMany(),
    prisma.skill.deleteMany(),
    prisma.misconception.deleteMany(),
    // D1 — cascades RoleFeatureOverride/UserFeatureOverride via featureKey FK.
    prisma.featureFlag.deleteMany(),
    // Classroom tools — ClassroomSession.lessonId is onDelete:SetNull (not
    // Cascade), so deleting Lesson above does NOT clean these up; cascades
    // to ClassroomRandomPick/ClassroomPoll(+Vote)/WordCloud(+Submission)/
    // GroupingSession(+GroupMembership). InteractiveBoard/Whiteboard/
    // TimerTemplate cascade from User below instead (ownerId onDelete:Cascade).
    prisma.classroomSession.deleteMany(),
    prisma.user.deleteMany(),
  ]);
  for (const name of Object.values(RoleName)) {
    await prisma.role.upsert({ where: { name }, update: {}, create: { name } });
  }
}

beforeEach(cleanDb);

afterAll(async () => {
  await prisma.$disconnect();
});
