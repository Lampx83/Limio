"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { canSearch, lessonHref, type Found as Hit } from "@/lib/courseFind";
import { useCloseLessonDrawer } from "@/components/language/LessonFrameContext";
import { useT } from "@/lib/i18n/client";

type Answer = { query: string; results: Hit[] } | { query: string; failed: true };

/** Ô tra từ của khoá: gõ từ, phiên âm hay nghĩa, bấm kết quả hoặc Enter để tới đúng mục trong bài. */
export default function CourseFindBox({ courseId, slug }: { courseId: string; slug: string }) {
  const t = useT();
  const router = useRouter();
  const closeDrawer = useCloseLessonDrawer();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Answer | null>(null);
  const asked = query.trim();

  useEffect(() => {
    if (!canSearch(asked)) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/courses/${courseId}/find?q=${encodeURIComponent(asked)}`, { signal: abort.signal });
        if (!res.ok) throw new Error(String(res.status));
        setFound({ query: asked, results: ((await res.json()) as { results: Hit[] }).results });
      } catch {
        if (!abort.signal.aborted) setFound({ query: asked, failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [asked, courseId]);

  const current = canSearch(asked) ? found : null;
  const results = current && "results" in current ? current.results : [];
  const href = (h: Hit) => lessonHref(slug, h);

  return (
    <form
      role="search"
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (current?.query !== asked || !results[0]) return;
        closeDrawer();
        router.push(href(results[0]));
      }}
    >
      <label className="relative block">
        <span className="sr-only">{t("learn.find.label")}</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("learn.find.placeholder")}
          autoComplete="off"
          className="input w-full pl-9"
        />
      </label>
      <Link href={`/learn/${slug}/dictionary`} onClick={closeDrawer} className="link mt-2 inline-block text-sm">
        {t("learn.dict.open")}
      </Link>
      <div aria-live="polite">
        {current && "failed" in current && <p className="mt-2 text-sm text-muted">{t("learn.find.failed")}</p>}
        {current && "results" in current && current.query === asked && results.length === 0 && (
          <p className="mt-2 text-sm text-muted">{t("learn.find.none")}</p>
        )}
        {results.length > 0 && (
          <ul className="card mt-2 max-h-96 overflow-y-auto !p-1">
            {results.map((h) => (
              <li key={`${h.lessonId}#${h.anchor}#${h.text}`}>
                <Link href={href(h)} onClick={closeDrawer} className="block rounded-lg px-3 py-2 transition-colors hover:bg-brand-soft">
                  <span className="block text-sm font-semibold">
                    {h.text} {h.reading && <span className="font-normal text-muted">{h.reading}</span>}
                  </span>
                  {h.meaning && <span className="block text-sm text-muted">{h.meaning}</span>}
                  <span className="block text-xs text-faint">{h.lessonTitle}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}
