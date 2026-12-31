"use client";

import { useEffect, useState } from "react";
import { PRACTICE_COMPLETE_EVENT, PRACTICE_PROGRESS_EVENT, type PracticeProgressDetail, type PracticeTabMeta } from "@/lib/practiceTabMeta";

/** Một bài luyện nằm xen trong bài: dòng tên "Exercise 3 · Nghe hiểu" rồi tới phiếu câu hỏi. */
export default function InlinePractice({ n, title, children }: { n: number; title?: string; children: React.ReactNode }) {
  return (
    <div data-testid={`inline-practice-${n}`} className="scroll-mt-24">
      <p className="text-h4 pt-2 font-semibold text-brand-700">
        Exercise {n}
        {title ? ` · ${title}` : ""}
      </p>
      {children}
    </div>
  );
}

/** Báo cho thanh đáy khi mọi bài luyện xen kẽ đã kiểm hết, như PracticeTabs làm với bố cục tab. */
export function InlinePracticeProgress({ metas }: { metas: PracticeTabMeta[] }) {
  const ids = metas.flatMap((m) => m.ids ?? []);
  const [live, setLive] = useState<Record<string, boolean>>(() => Object.fromEntries(metas.flatMap((m) => m.checked ?? []).map((id) => [id, true])));
  useEffect(() => {
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent<PracticeProgressDetail>).detail;
      if (!d) return;
      const checked = new Set(d.checked);
      setLive((prev) => ({ ...prev, ...Object.fromEntries(d.ids.map((id) => [id, checked.has(id)])) }));
    };
    window.addEventListener(PRACTICE_PROGRESS_EVENT, onProgress);
    return () => window.removeEventListener(PRACTICE_PROGRESS_EVENT, onProgress);
  }, []);
  const has = ids.length > 0;
  const done = has && ids.every((id) => live[id]);
  useEffect(() => {
    if (has) window.dispatchEvent(new CustomEvent(PRACTICE_COMPLETE_EVENT, { detail: { done } }));
  }, [has, done]);
  return null;
}
