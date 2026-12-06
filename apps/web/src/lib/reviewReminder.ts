import { reviewReminderToken, type DueReviewReminder } from "@feedbackme/core-feedback";

/** Dựng thư nhắc ôn từ một lượt đến hạn (tầng web ghép core-feedback với mẫu thư của core-lms). */
export function reviewReminderMail(r: DueReviewReminder, siteUrl: string, secret: string) {
  return {
    key: r.courseLanguage.startsWith("en") ? ("flashcard.review_due_en" as const) : ("flashcard.review_due" as const),
    to: r.email,
    organizationId: r.organizationId,
    variables: {
      learnerName: r.displayName,
      courseTitle: r.courseTitle,
      dueCount: r.dueCount,
      reviewUrl: `${siteUrl}/learn/${r.courseSlug}/flashcards`,
      unsubscribeUrl: `${siteUrl}/unsubscribe/review?e=${r.enrollmentId}&t=${reviewReminderToken(r.enrollmentId, secret)}`,
    },
  };
}
