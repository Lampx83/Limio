"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pause, Search, Volume2 } from "lucide-react";
import { useExclusiveAudio } from "@/components/useExclusiveAudio";
import { canSearch, findHeadings, groupByLetter, lessonHref, type Found, type Heading } from "@/lib/courseFind";
import { useT } from "@/lib/i18n/client";

/** Từ điển của khoá: ô tra theo từ, phiên âm, nghĩa, ví dụ, tên bài; chưa gõ thì là bảng A–Z, mỗi lần một chữ cái. Lọc ngay trên máy người học. */
export default function CourseDictionary({ slug, entries }: { slug: string; entries: Heading[] }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [letter, setLetter] = useState<string | null>(null);
  const { playingId, toggle } = useExclusiveAudio();
  // Bảng A–Z chỉ gồm mục có nghĩa; tiêu đề trơn trong bài (vd điểm ngữ pháp) vẫn tra được ở ô tìm.
  const groups = useMemo(() => {
    const words = entries.filter((e) => e.meaning);
    return groupByLetter(words.length ? words : entries);
  }, [entries]);
  const group = groups.find((g) => g.letter === letter) ?? groups[0];
  const results = canSearch(query) ? findHeadings(entries, query.trim(), 100) : null;

  const sound = (id: string, url: string, label: string) => (
    <button
      type="button"
      onClick={() => toggle(id, url)}
      aria-label={label}
      aria-pressed={playingId === id}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-token hover:bg-brand-soft"
    >
      {playingId === id ? <Pause size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
    </button>
  );

  const row = (h: Heading | Found) => {
    const id = `${h.lessonId}#${h.anchor}#${h.text}`;
    return (
      <li key={id} className="border-b border-token py-3 last:border-b-0">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <Link href={lessonHref(slug, h)} className="link text-lg font-semibold">
                {h.text}
              </Link>
              {h.reading && <span className="text-sm text-muted">{h.reading}</span>}
            </p>
            {h.meaning && <p className="text-sm">{h.meaning}</p>}
            <p className="text-xs text-faint">
              {h.lessonTitle}
              {"matched" in h && h.matched !== "name" && ` · ${t(`learn.dict.matched.${h.matched}`)}`}
            </p>
          </div>
          {h.audioUrl && sound(id, h.audioUrl, `${t("learn.dict.play")}: ${h.text}`)}
        </div>
        {h.example && (
          <div className="mt-2 flex items-start gap-3 border-l-2 border-token pl-3">
            <div className="min-w-0 flex-1 text-sm">
              <p>{h.example}</p>
              {h.exampleReading && <p className="text-muted">{h.exampleReading}</p>}
              {h.exampleMeaning && <p className="text-muted">{h.exampleMeaning}</p>}
            </div>
            {h.exampleAudioUrl && sound(`${id}:vd`, h.exampleAudioUrl, `${t("learn.dict.playExample")}: ${h.text}`)}
          </div>
        )}
        {h.note && (
          <details className="mt-1 text-sm">
            <summary className="link cursor-pointer">{t("learn.dict.note")}</summary>
            <p className="mt-1 text-muted">{h.note}</p>
          </details>
        )}
      </li>
    );
  };

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">{t("learn.find.label")}</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("learn.find.placeholder")} autoComplete="off" className="input w-full pl-9" />
      </label>
      {results ? (
        <div aria-live="polite">
          {results.length === 0 ? <p className="mt-4 text-sm text-muted">{t("learn.find.none")}</p> : <ul className="mt-2">{results.map(row)}</ul>}
        </div>
      ) : (
        group && (
          <>
            <nav aria-label={t("learn.dict.letters")} className="mt-4 flex flex-wrap gap-1">
              {groups.map((g) => (
                <button
                  key={g.letter}
                  type="button"
                  onClick={() => setLetter(g.letter)}
                  aria-current={g.letter === group.letter ? "true" : undefined}
                  className={`flex h-10 min-w-10 items-center justify-center rounded-lg border px-2 text-sm font-medium ${g.letter === group.letter ? "border-brand-500 bg-brand-soft" : "border-token hover:bg-brand-soft"}`}
                >
                  {g.letter}
                </button>
              ))}
            </nav>
            <section className="mt-6">
              <h2 className="text-h3">
                {group.letter} <span className="text-sm font-normal text-faint">({group.entries.length})</span>
              </h2>
              <ul>{group.entries.map(row)}</ul>
            </section>
          </>
        )
      )}
    </div>
  );
}
