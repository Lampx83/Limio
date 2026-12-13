import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@feedbackme/db";
import { isUserEnrolled } from "@feedbackme/core-lms";
import { getFlashcardQueue, getReviewReminder, type FlashcardQueueReason } from "@feedbackme/core-feedback";
import { FLASHCARD_MODES, isFlashcardMode } from "@feedbackme/shared-types";
import { getT } from "@/lib/i18n/server";
import { auth } from "@/lib/auth";
import EmptyState from "@/components/ui/EmptyState";
import FlashcardSession from "@/components/FlashcardSession";
import ReviewReminderToggle from "@/components/ReviewReminderToggle";
import { arTargetsOf } from "@/lib/ar/targets";

export const dynamic = "force-dynamic";

const EMPTY_KEY = {
  not_enrolled: "learn.flash.empty.not_enrolled",
  empty_deck: "learn.flash.empty.empty_deck",
  no_audio_cards: "learn.flash.empty.no_audio_cards",
  no_situation_cards: "learn.flash.empty.no_situation_cards",
  all_done: "learn.flash.empty.all_done",
} as const satisfies Record<FlashcardQueueReason, string>;

/**
 * LANG G4 — ôn flashcard từ vựng của chính học viên đang đăng nhập. Không nhận userId
 * từ URL. Chế độ hỏi đi qua `?mode=`; đổi chế độ là tải lại phiên từ máy chủ.
 */
export default async function FlashcardsPage(
  props: {
    params: Promise<{ slug: string }>;
    searchParams?: Promise<{ mode?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const t = await getT();
  const session = await auth();
  if (!session?.user?.id) redirect(`/signin?callbackUrl=/learn/${params.slug}/flashcards`);
  const userId = session.user.id;

  const course = await prisma.course.findUnique({
    where: { slug: params.slug },
    select: { id: true, title: true, language: true },
  });
  if (!course) notFound();
  if (!(await isUserEnrolled(userId, course.id))) redirect(`/catalog/${params.slug}?locked=1`);

  const mode = isFlashcardMode(searchParams?.mode) ? searchParams.mode : "term_to_meaning";
  const [queue, reminder] = await Promise.all([
    getFlashcardQueue(userId, course.id, { mode }),
    getReviewReminder(userId, course.id),
  ]);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 lg:px-6">
      <Link href={`/learn/${params.slug}`} className="link inline-flex items-center gap-1 text-sm">
        ← {course.title}
      </Link>
      <h1 className="text-h1 mt-3">{t("learn.flash.title")}</h1>

      <nav aria-label={t("learn.flash.modesAria")} className="mt-4 flex flex-wrap gap-2">
        {FLASHCARD_MODES.filter((m) => m !== "situation_to_term" || queue.hasSituations || m === mode).map((m) => (
          <Link
            key={m}
            href={`/learn/${params.slug}/flashcards?mode=${m}`}
            aria-current={m === mode ? "page" : undefined}
            className={`rounded-lg border px-3 py-1 text-sm ${
              m === mode ? "border-brand-200 bg-brand-soft text-brand-700" : "border-token hover:bg-brand-soft"
            }`}
          >
            {t(`learn.flash.mode.${m}`)}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {queue.cards.length > 0 ? (
          <FlashcardSession
            key={queue.cards.map((c) => c.itemId).join(",")}
            courseId={course.id}
            slug={params.slug}
            mode={mode}
            initialCards={queue.cards}
            ownSentences={queue.ownSentences}
          />
        ) : (
          <EmptyState title={t("learn.flash.title")} description={t(EMPTY_KEY[queue.reason ?? "all_done"])} />
        )}
      </div>

      {course.language.startsWith("en") && (
        <p className="mt-6">
          <Link href={`/learn/${params.slug}/palace`} className="link">
            {t("practice.palace.enter")}
          </Link>
        </p>
      )}

      {arTargetsOf(params.slug).length > 0 && (
        <p className="mt-3">
          <Link href={`/learn/${params.slug}/ar`} className="link">
            {t("practice.ar.enter")}
          </Link>
        </p>
      )}

      {queue.reason !== "empty_deck" && <ReviewReminderToggle courseId={course.id} initial={reminder} />}
    </main>
  );
}
