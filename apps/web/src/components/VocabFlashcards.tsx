"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, RotateCw, Shuffle, Volume2 } from "lucide-react";
import { SOURCE_TEXT_COLOR } from "@/lib/langText";
import { useT } from "@/lib/i18n/client";
import type { VocabViewItem } from "./VocabListView";

/**
 * Thẻ ghi nhớ dạng thẻ lật: mỗi lần một thẻ, bấm (hoặc Cách / Enter) để lật, mũi tên trái/phải để chuyển thẻ.
 * Mặt trước là từ (kèm phiên âm nếu đang bật), có tranh thì tranh nằm trên; mặt sau là nghĩa, ghi chú và ví dụ. Có thể đổi chiều (mặt trước là nghĩa để đoán
 * từ) và xáo thẻ. Mọi chữ là text node — React tự thoát HTML.
 */
export default function VocabFlashcards({
  items,
  showReading,
  playingId,
  onToggleAudio,
}: {
  items: VocabViewItem[];
  showReading: boolean;
  playingId: string | null;
  onToggleAudio: (id: string, url: string) => void;
}) {
  const t = useT();
  const [order, setOrder] = useState<number[]>(() => items.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reverse, setReverse] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Danh sách từ đổi (giảng viên sửa bài) thì dựng lại thứ tự, tránh trỏ ra ngoài mảng.
  useEffect(() => {
    setOrder(items.map((_, i) => i));
    setPos(0);
    setFlipped(false);
  }, [items]);

  const total = items.length;
  const item = items[order[Math.min(pos, total - 1)] ?? 0];
  if (!item) return null;

  const go = (next: number) => {
    setPos(Math.min(total - 1, Math.max(0, next)));
    setFlipped(false);
  };
  const shuffle = () => {
    const a = items.map((_, i) => i);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    setOrder(a);
    setPos(0);
    setFlipped(false);
    rootRef.current?.focus();
  };
  const playing = playingId === item.id;
  const progress = total > 1 ? (pos / (total - 1)) * 100 : 100;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(pos + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(pos - 1);
    } else if ((e.key === " " || e.key === "Enter") && e.target === e.currentTarget) {
      e.preventDefault();
      setFlipped((v) => !v);
    }
  };

  const termFace = (
    <>
      <p className={`text-3xl font-semibold leading-snug sm:text-4xl ${SOURCE_TEXT_COLOR}`}>{item.term}</p>
      {/* Tắt phiên âm = làm mờ, không gỡ khỏi thẻ: chữ của từ giữ nguyên vị trí, người học vẫn thấy chỗ đó có phiên âm. */}
      {item.reading && (
        <p data-masked={showReading ? undefined : "true"} className={`mt-2 text-lg text-muted ${showReading ? "" : "select-none blur-sm"}`}>
          {item.reading}
        </p>
      )}
    </>
  );
  // Ghi chú và ví dụ đi cùng nhau ở mặt sau: ví dụ chứa chính từ cần đoán nên không bao giờ nằm ở mặt trước.
  const extras = (
    <>
      {item.note && <p className="mt-2 text-sm italic text-muted">{item.note}</p>}
      {item.example && (
        <div className="mt-4 w-full max-w-md border-l-2 border-brand-300 bg-brand-soft/60 py-1.5 pl-3 pr-2 text-left">
          <p className="text-body">
            <span className={SOURCE_TEXT_COLOR}>{item.example}</span>
            {item.exampleReading && (
              <span data-masked={showReading ? undefined : "true"} className={`ml-2 text-meta text-muted ${showReading ? "" : "select-none blur-sm"}`}>
                {item.exampleReading}
              </span>
            )}
          </p>
          {item.exampleMeaning && <p className="text-meta text-muted">{item.exampleMeaning}</p>}
        </div>
      )}
    </>
  );
  const meaningText = (
    /* Nghĩa dài (cả câu định nghĩa) thì chữ nhỏ hơn để thẻ không tràn. */
    <p className={`font-semibold leading-snug text-[rgb(var(--text))] ${item.meaning.length > 60 ? "text-lg sm:text-xl" : "text-2xl sm:text-3xl"}`}>{item.meaning}</p>
  );
  const front = reverse ? meaningText : termFace;
  const back = reverse ? (
    <>
      {termFace}
      {extras}
    </>
  ) : (
    <>
      {meaningText}
      {extras}
    </>
  );
  const hint = reverse ? t("practice.fc.vf.hintTerm") : t("practice.fc.vf.hintMeaning");
  // Có tranh ở bất kỳ thẻ nào thì mọi thẻ cao bằng nhau, chuyển thẻ không bị giật.
  const hasPictures = items.some((i) => !!i.imageUrl);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label={t("practice.fc.vf.aria")}
      className="space-y-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span className="tabular-nums" aria-live="polite">
          {t("practice.fc.vf.pos", { a: pos + 1, b: total })}
        </span>
        <span className="inline-flex items-center gap-1">
          <button type="button" onClick={() => { setReverse((v) => !v); setFlipped(false); }} className="btn-pill" aria-pressed={reverse} title={t("practice.fc.vf.switchTitle")}>
            <RotateCw size={14} aria-hidden />
            {reverse ? t("practice.fc.vf.frontMeaning") : t("practice.fc.vf.frontTerm")}
          </button>
          {total > 1 && (
            <button type="button" onClick={shuffle} className="btn-pill" title={t("practice.fc.vf.shuffleTitle")}>
              <Shuffle size={14} aria-hidden />
              {t("practice.fc.vf.shuffle")}
            </button>
          )}
        </span>
      </div>

      <div className="flip-card mx-auto w-full max-w-xl" data-flipped={flipped ? "true" : "false"}>
        {/* div chứ không phải button: bên trong có đoạn văn và khối ví dụ (button chỉ chứa được nội dung dòng). Bàn phím do khung ngoài lo. */}
        <div
          role="button"
          tabIndex={-1}
          // Bấm liên tiếp để lật qua lật lại: lần bấm thứ 2 trở đi trình duyệt sẽ bôi đen cả từ (double-click),
          // nên chặn bôi đen ở mousedown và không coi đó là "đang chọn chữ để copy". Chỉ lần bấm đơn mới nhường
          // cho việc bôi đen có chủ ý (kéo chuột chọn chữ).
          onMouseDown={(e) => {
            if (e.detail > 1) e.preventDefault();
          }}
          onClick={(e) => {
            if (e.detail <= 1 && window.getSelection()?.toString()) return;
            setFlipped((v) => !v);
          }}
          aria-label={flipped ? t("practice.fc.vf.flipBack") : t("practice.fc.flip")}
          className={`flip-card-inner relative block w-full cursor-pointer rounded-2xl text-center ${
            hasPictures ? "min-h-[22rem] sm:min-h-[27rem]" : "min-h-[17rem] sm:min-h-[19rem]"
          }`}
        >
          <span
            aria-hidden={flipped}
            className="flip-face absolute inset-0 flex flex-col items-center justify-center rounded-2xl border border-token bg-[rgb(var(--surface))] p-6 shadow-card"
          >
            {item.imageUrl && (
              // alt rỗng: tranh chỉ gợi ý, không được đọc ra từ đang đoán.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={item.id} src={item.imageUrl} alt="" draggable={false} className="mb-4 aspect-video w-full max-w-md rounded-xl object-cover" />
            )}
            {front}
            <span className="absolute bottom-3 text-caption text-muted">{hint}</span>
          </span>
          <span
            aria-hidden={!flipped}
            className="flip-face flip-back absolute inset-0 flex flex-col items-center justify-center overflow-y-auto rounded-2xl border border-brand-200 bg-[rgb(var(--brand-soft))] p-6 shadow-card"
          >
            {back}
          </span>
        </div>
        {item.audioUrl && (
          <button
            type="button"
            aria-label={t("practice.fc.listenTerm", { term: item.term })}
            aria-pressed={playing}
            onClick={() => onToggleAudio(item.id, item.audioUrl!)}
            className={`absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              playing ? "border-brand-400 bg-brand-100 text-brand-800" : "border-token bg-[rgb(var(--surface))] hover:bg-brand-soft"
            }`}
          >
            {playing ? <Pause size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
          </button>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-xl items-center gap-3">
        <button type="button" onClick={() => go(pos - 1)} disabled={pos === 0} className="btn-secondary btn-sm" aria-label={t("practice.fc.vf.prevAria")}>
          <ArrowLeft size={16} aria-hidden />
          {t("practice.fc.vf.prev")}
        </button>
        <div
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]"
          role="progressbar"
          aria-label={t("practice.fc.vf.seen")}
          aria-valuenow={pos + 1}
          aria-valuemin={1}
          aria-valuemax={total}
        >
          <div className="h-1.5 rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <button type="button" onClick={() => go(pos + 1)} disabled={pos === total - 1} className="btn-primary btn-sm" aria-label={t("practice.fc.vf.nextAria")}>
          {t("practice.fc.vf.next")}
          <ArrowRight size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
