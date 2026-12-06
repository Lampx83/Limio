import { describe, expect, it } from "vitest";
import { renderTemplate } from "../templates";

describe("mẫu thư nhắc ôn", () => {
  const variables = { learnerName: "Mai", courseTitle: "English Idioms", dueCount: 7, reviewUrl: "https://limio.vn/on", unsubscribeUrl: "https://limio.vn/tat" };

  it.each(["flashcard.review_due", "flashcard.review_due_en"] as const)("%s có số thẻ, đường ôn và đường tắt nhắc ở cả hai bản", async (key) => {
    const mail = await renderTemplate({ key, variables });
    expect(mail.subject).toContain("7");
    for (const body of [mail.html, mail.text]) {
      expect(body).toContain("https://limio.vn/on");
      expect(body).toContain("https://limio.vn/tat");
      expect(body).toContain("English Idioms");
    }
  });
});
