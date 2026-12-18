"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { canSearch, lessonHref, readRecent, rememberRecent, type Found as Hit, type Heading } from "@/lib/courseFind";
import { useCloseLessonDrawer } from "@/components/language/LessonFrameContext";
import { useT } from "@/lib/i18n/client";

type Answer = { query: string; results: Hit[] } | { query: string; failed: true };

/** Ô tra từ của khoá: gõ từ, phiên âm hay nghĩa, bấm kết quả hoặc Enter để tới đúng mục trong bài.
 *  10 kết quả người học đã mở gần nhất được nhớ ở máy (theo khoá) và hiện lại khi ô còn trống. */
export default function CourseFindBox({ courseId, slug }: { courseId: string; slug: string }) {
  const t = useT();
  const router = useRouter();
  const closeDrawer = useCloseLessonDrawer();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Answer | null>(null);
  const asked = query.trim();
  const storeKey = `limio:recent-finds:${courseId}`;
  const [recent, setRecent] = useState<Heading[]>([]);

  useEffect(() => {
    try {
      setRecent(readRecent(localStorage.getItem(storeKey)));
    } catch {
      setRecent([]); // trình duyệt chặn lưu trữ: bỏ qua, tra từ vẫn dùng được
    }
  }, [storeKey]);

  const remember = (h: Heading) => {
    const next = rememberRecent(recent, h);
    setRecent(next);
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {}
  };
  const forget = () => {
    setRecent([]);
    try {
      localStorage.removeItem(storeKey);
    } catch {}
  };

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
  const href = (h: Heading) => lessonHref(slug, h);

  return (
    <form
      role="search"
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (current?.query !== asked || !results[0]) return;
        remember(results[0]);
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
                <Link
                  href={href(h)}
                  onClick={() => {
                    remember(h);
                    closeDrawer();
                  }}
                  className="block rounded-lg px-3 py-2 transition-colors hover:bg-brand-soft"
                >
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
        {!canSearch(asked) && recent.length > 0 && (
          <section className="mt-3" aria-label={t("learn.find.recent")}>
            <div className="flex items-center justify-between px-1">
              <h3 className="text-meta font-semibold text-muted">{t("learn.find.recent")}</h3>
              <button type="button" data-clear-recent onClick={forget} className="link text-xs">
                {t("learn.find.clearRecent")}
              </button>
            </div>
            <ul className="card mt-1 max-h-96 overflow-y-auto !p-1">
              {recent.map((h) => (
                <li key={`${h.lessonId}#${h.anchor}#${h.text}`}>
                  <Link href={href(h)} onClick={() => { remember(h); closeDrawer(); }} className="block rounded-lg px-3 py-2 transition-colors hover:bg-brand-soft">
                    <span className="block text-sm font-semibold">
                      {h.text} {h.reading && <span className="font-normal text-muted">{h.reading}</span>}
                    </span>
                    {h.meaning && <span className="block text-sm text-muted">{h.meaning}</span>}
                    <span className="block text-xs text-faint">{h.lessonTitle}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </form>
  );
}
