import Link from "next/link";
import type { MessageKey } from "@/lib/i18n/dict";

type OpenLesson = { id: string; title: string; module: { title: string } };

/** Cuối bài học mở công khai: bài trước, bài tiếp và danh sách bài đọc được. Khách tới từ Google nhờ vậy không gặp ngõ cụt. */
export default function PublicLessonNav({ slug, currentId, lessons, t }: { slug: string; currentId: string; lessons: OpenLesson[]; t: (key: MessageKey) => string }) {
  if (lessons.length < 2) return null;
  const at = lessons.findIndex((l) => l.id === currentId);
  const prev = at > 0 ? lessons[at - 1] : undefined;
  const next = at >= 0 ? lessons[at + 1] : undefined;
  const href = (id: string) => `/learn/${slug}/lessons/${id}`;
  const modules: { title: string; lessons: OpenLesson[] }[] = [];
  for (const l of lessons) {
    const last = modules[modules.length - 1];
    if (last?.title === l.module.title) last.lessons.push(l);
    else modules.push({ title: l.module.title, lessons: [l] });
  }
  const step = "rounded-2xl border border-token bg-[rgb(var(--surface))] p-4 hover:border-brand-400";

  return (
    <nav aria-label={t("learn.publicNav.all")} className="mt-10">
      <div className="grid gap-3 sm:grid-cols-2">
        {prev && (
          <Link href={href(prev.id)} prefetch={false} rel="prev" className={step}>
            <span className="block text-sm text-muted">{t("learn.publicNav.prev")}</span>
            <span className="font-semibold">{prev.title}</span>
          </Link>
        )}
        {next && (
          <Link href={href(next.id)} prefetch={false} rel="next" className={`${step} sm:col-start-2 sm:text-right`}>
            <span className="block text-sm text-muted">{t("learn.publicNav.next")}</span>
            <span className="font-semibold">{next.title}</span>
          </Link>
        )}
      </div>
      <h2 className="text-h3 mt-10">{t("learn.publicNav.all")}</h2>
      <div className="mt-4 gap-8 sm:columns-2">
        {modules.map((m, i) => (
          <section key={i} className="mb-6 break-inside-avoid">
            <h3 className="font-semibold">{m.title}</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {m.lessons.map((l) => (
                <li key={l.id}>
                  {l.id === currentId ? (
                    <span aria-current="page" className="font-semibold text-brand-700">
                      {l.title}
                    </span>
                  ) : (
                    <Link href={href(l.id)} prefetch={false} className="text-muted hover:underline">
                      {l.title}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
