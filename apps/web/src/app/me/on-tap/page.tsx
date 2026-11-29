import { redirect } from "next/navigation";
import { getQuestionReviewQueue } from "@feedbackme/core-feedback";
import { getQuestionForReview } from "@feedbackme/core-lms";
import { auth } from "@/lib/auth";
import { getUiLang } from "@/lib/i18n/server";
import QuestionReviewSession, { type ReviewSessionItem } from "./QuestionReviewSession";
import type { Question } from "@/components/quiz/questionInputTypes";

export const dynamic = "force-dynamic";

/**
 * Ôn tập: câu từng làm sai quay lại theo lịch cách quãng (docs/tieu-chi/on-lai-cau-sai.md). Hàng đợi (core-feedback) chỉ
 * cho biết CÂU NÀO đến hạn; nội dung câu (không kèm đáp án) do core-lms dựng — hai module không import nhau nên trang này nối.
 */
export default async function ReviewPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login?next=/me/on-tap");

  const queue = await getQuestionReviewQueue(userId);
  const loaded = await Promise.all(
    queue.items.map(async (it): Promise<ReviewSessionItem | null> => {
      try {
        const r = await getQuestionForReview(userId, it.questionId);
        return { question: r.question as unknown as Question, quizTitle: r.quizTitle, reviewedCount: it.reviewedCount };
      } catch {
        // Câu đã bị xoá/ẩn/khoá không còn ôn được: bỏ qua, không làm hỏng cả phiên.
        return null;
      }
    }),
  );
  const items = loaded.filter((x): x is ReviewSessionItem => x !== null);
  const lang = await getUiLang();

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 lg:px-6">
      <h1 className="h-display text-2xl font-bold sm:text-3xl">Ôn tập</h1>
      <p className="mt-1 text-sm text-muted">
        Câu bạn từng làm sai quay lại theo lịch: trả lời đúng thì lần sau cách xa hơn, sai thì ngày mai gặp lại.
        {queue.dueCount > 0 && <> Hôm nay có {queue.dueCount} câu đến hạn.</>}
      </p>
      <QuestionReviewSession items={items} dueCount={queue.dueCount} lang={lang} />
    </main>
  );
}
