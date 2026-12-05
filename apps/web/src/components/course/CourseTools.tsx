"use client";

import { useId } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";
import CourseFindBox from "./CourseFindBox";
import { useT } from "@/lib/i18n/client";

/**
 * Công cụ học của khoá (cột phải của trang khoá, tab "Công cụ" của trang bài): từ điển và thẻ lật từ vựng ôn giãn cách.
 * `review`: dòng tình trạng thẻ, null khi không hiện lối vào thẻ. `heading={false}`: chỗ đặt đã có tên sẵn (tab).
 */
export default function CourseTools({
  courseId,
  slug,
  dictionary,
  review,
  heading = true,
  className,
}: {
  courseId: string;
  slug: string;
  dictionary: boolean;
  review: string | null;
  heading?: boolean;
  className?: string;
}) {
  const t = useT();
  const titleId = useId();
  if (!dictionary && review === null) return null;
  return (
    <section aria-labelledby={heading ? titleId : undefined} aria-label={heading ? undefined : t("learn.tools.title")} className={className}>
      {heading && (
        <h2 id={titleId} className="text-base font-semibold">
          {t("learn.tools.title")}
        </h2>
      )}
      {dictionary && <CourseFindBox courseId={courseId} slug={slug} />}
      {review !== null && (
        <Link href={`/learn/${slug}/flashcards`} className="card mt-3 flex items-center gap-3 !p-4 transition-colors hover:bg-brand-soft">
          <Layers className="h-5 w-5 shrink-0 text-brand-600" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{t("learn.tools.flashcards")}</span>
            <span className="block text-sm text-muted">{review}</span>
          </span>
        </Link>
      )}
    </section>
  );
}
