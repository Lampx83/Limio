import Link from "next/link";
import type { LearnerPlacement } from "@feedbackme/core-lms";
import { PLACEMENT_LEVEL_LABELS } from "@feedbackme/shared-types";
import { formatScore } from "@/lib/formatScore";
import type { UiLang } from "@/lib/i18n/core";
import { tFor } from "@/lib/i18n/tFor";
import RefreshWhileGrading from "./RefreshWhileGrading";

/** Kiểm tra đầu vào của học viên: mời làm, làm tiếp, chờ chấm, hoặc trình độ kèm bài nên bắt đầu. Dùng ở trang khoá và trang kết quả. */
export default function PlacementCard({ slug, placement: p, completed, lang, heading: H = "h2" }: {
  slug: string;
  placement: LearnerPlacement;
  completed: ReadonlySet<string>;
  lang?: UiLang;
  heading?: "h1" | "h2";
}) {
  const t = tFor(lang);
  const exam = `/learn/${slug}/exams/${p.examId}`;
  const next = p.lessons.find((l) => !completed.has(l.id));
  return (
    <section className="card" aria-labelledby="placement-title">
      <H id="placement-title" className="text-h3">{t("learn.placement.title")}</H>
      {p.state === "todo" && (
        <>
          <p className="mt-2 text-body">{t("learn.placement.invite")}</p>
          <p className="mt-1 text-body text-muted">{t("learn.placement.size", { q: p.questions, m: p.minutes })}</p>
          <p className="mt-1 text-body text-muted">{t("learn.placement.optional")}</p>
          <Link href={exam} className="btn-primary mt-4 inline-flex">{t("learn.placement.start")}</Link>
        </>
      )}
      {p.state === "doing" && (
        <>
          <p className="mt-2 text-body">{t("learn.placement.doing")}</p>
          <Link href={exam} className="btn-primary mt-4 inline-flex">{t("learn.placement.resume")}</Link>
        </>
      )}
      {p.state === "waiting" && (
        <>
          <p className="mt-2 text-body" role="status">{t("learn.placement.waiting")}</p>
          <RefreshWhileGrading />
        </>
      )}
      {p.state === "done" && p.level && (
        <>
          <p className="mt-2 text-h4">{t("learn.placement.level", { level: PLACEMENT_LEVEL_LABELS[p.level] })}</p>
          <p className="mt-1 text-body text-muted">{t("learn.placement.score", { score: formatScore(p.score!), total: formatScore(p.totalPoints) })}</p>
          {next ? (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-body">{t("learn.placement.startFrom")} <strong>{next.title}</strong></p>
              <Link href={`/learn/${slug}/lessons/${next.id}`} className="btn-primary">{t("learn.placement.enter")}</Link>
            </div>
          ) : (
            <p className="mt-3 text-body">{t(p.lessons.length > 0 ? "learn.placement.allDone" : "learn.placement.noLessons")}</p>
          )}
        </>
      )}
      {p.retakeOpen && (
        <p className="mt-4 text-body">
          {t("learn.placement.retakeHint")} <Link href={`${exam}?retake=1`} className="link">{t("learn.placement.retake")}</Link>
        </p>
      )}
    </section>
  );
}
