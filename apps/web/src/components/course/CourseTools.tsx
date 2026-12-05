"use client";

import Link from "next/link";
import { Layers } from "lucide-react";
import CourseFindBox from "./CourseFindBox";
import { useT } from "@/lib/i18n/client";

/** Khối công cụ học ở đầu trang khoá: từ điển của khoá và thẻ lật từ vựng ôn giãn cách. `review`: dòng tình trạng thẻ, null khi khoá không có thẻ. */
export default function CourseTools({ courseId, slug, dictionary, review }: { courseId: string; slug: string; dictionary: boolean; review: string | null }) {
  const t = useT();
  if (!dictionary && review === null) return null;
  return (
    <section aria-labelledby="course-tools-title">
      <h2 id="course-tools-title" className="text-xl font-semibold">
        {t("learn.tools.title")}
      </h2>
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
