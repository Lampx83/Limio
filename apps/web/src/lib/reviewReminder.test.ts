import { describe, expect, it } from "vitest";
import { reviewReminderToken, type DueReviewReminder } from "@feedbackme/core-feedback";
import { reviewReminderMail } from "./reviewReminder";

const due: DueReviewReminder = {
  enrollmentId: "11111111-2222-4333-8444-555555555555",
  userId: "u",
  courseId: "c",
  dueCount: 7,
  email: "a@e.com",
  displayName: "Mai",
  courseTitle: "English Idioms",
  courseSlug: "english-idioms",
  courseLanguage: "en",
  organizationId: "org",
};

describe("reviewReminderMail", () => {
  it("dẫn thẳng tới trang ôn của khoá và kèm đường tắt nhắc của đúng lượt ghi danh", () => {
    const mail = reviewReminderMail(due, "https://limio.vn", "bi-mat");
    expect(mail).toMatchObject({ to: "a@e.com", organizationId: "org", key: "flashcard.review_due_en" });
    expect(mail.variables).toEqual({
      learnerName: "Mai",
      courseTitle: "English Idioms",
      dueCount: 7,
      reviewUrl: "https://limio.vn/learn/english-idioms/flashcards",
      unsubscribeUrl: `https://limio.vn/unsubscribe/review?e=${due.enrollmentId}&t=${reviewReminderToken(due.enrollmentId, "bi-mat")}`,
    });
  });

  it("khoá không phải tiếng Anh dùng thư tiếng Việt", () => {
    expect(reviewReminderMail({ ...due, courseLanguage: "vi" }, "https://limio.vn", "s").key).toBe("flashcard.review_due");
  });
});
