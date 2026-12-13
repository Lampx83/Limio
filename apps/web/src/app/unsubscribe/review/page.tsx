import { getReviewReminderByToken } from "@feedbackme/core-feedback";
import { apiUrl } from "@/lib/apiUrl";
import { tFor } from "@/lib/i18n/tFor";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

/** Trang mở từ đường "tắt nhắc ôn" trong thư. Mở trang không đổi gì; phải bấm nút. */
export default async function UnsubscribeReviewPage(props: { searchParams?: Promise<{ e?: string; t?: string }> }) {
  const searchParams = await props.searchParams;
  const e = searchParams?.e ?? "";
  const token = searchParams?.t ?? "";
  const found = e && token ? await getReviewReminderByToken(e, token, process.env.NEXTAUTH_SECRET ?? "") : null;
  const t = tFor(found && !found.courseLanguage.startsWith("en") ? "vi" : "en");

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-12">
      {!found ? (
        <p className="banner-warning">{t("learn.flash.reminder.unsub.invalid")}</p>
      ) : (
        <>
          <h1 className="text-h2">{t("learn.flash.reminder.unsub.title", { course: found.courseTitle })}</h1>
          {found.enabled ? (
            <form method="post" action={apiUrl("/api/unsubscribe/review")} className="mt-6">
              <input type="hidden" name="e" value={e} />
              <input type="hidden" name="t" value={token} />
              <button type="submit" className="btn-primary">{t("learn.flash.reminder.unsub.button")}</button>
            </form>
          ) : (
            <p className="banner-success mt-6" role="status">{t("learn.flash.reminder.unsub.done")}</p>
          )}
        </>
      )}
    </main>
  );
}
