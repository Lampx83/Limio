"use client";

import { useState } from "react";
import { PenLine } from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import { useT } from "@/lib/i18n/client";
import type { OwnSentenceData } from "@/lib/ownSentencePublic";

export type { OwnSentenceData };

type Failure = "length" | "quota" | "unavailable" | "failed";

/**
 * «Câu của tôi» ở một thẻ từ: tự đặt câu, máy sửa, hình được vẽ sau. `initial` bỏ trống (`undefined`) = chưa biết đã
 * có câu hay chưa, hỏi máy chủ khi người học mở.
 */
export default function OwnSentence({ courseId, itemId, term, initial }: { courseId: string; itemId: string; term: string; initial?: OwnSentenceData | null }) {
  const t = useT();
  const [own, setOwn] = useState<OwnSentenceData | null>(initial ?? null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const endpoint = apiUrl(`/api/courses/${courseId}/flashcards/sentence/${encodeURIComponent(itemId)}`);

  async function show() {
    setOpen(true);
    if (initial !== undefined) return;
    try {
      const res = await fetch(endpoint);
      if (res.ok) setOwn(((await res.json()) as { own: OwnSentenceData | null }).own);
    } catch {
      /* chưa đọc được câu cũ: vẫn cho viết câu mới */
    }
  }

  async function send() {
    setBusy(true);
    setFailed(null);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sentence: text }) });
      const body = (await res.json().catch(() => null)) as { own?: OwnSentenceData; error?: string } | null;
      if (res.ok && body?.own) {
        setOwn(body.own);
        setOpen(false);
        setText("");
      } else setFailed(body?.error === "validation_failed" ? "length" : res.status === 429 ? "quota" : body?.error === "control_group" ? "unavailable" : "failed");
    } catch {
      setFailed("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    // Hàng thẻ từ bấm vào là phát âm thanh: không để cú bấm hay phím ở đây lọt lên trên.
    <div data-own-sentence className="space-y-2 pt-1 text-left" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {own && (
        <div className="space-y-1" role="status">
          <p className="text-caption text-muted">{t("practice.fc.own.mine")}</p>
          <p className="text-body font-medium">{own.corrected}</p>
          {own.changed && <p className="text-caption text-muted">{t("practice.fc.own.youWrote", { text: own.sentence })}</p>}
          {!own.usesTerm && <p className="text-caption text-danger-600">{t("practice.fc.own.notUsed", { term })}</p>}
          {own.note && <p className="text-meta">{own.note}</p>}
          {own.picture === "ready" && own.pictureUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={apiUrl(own.pictureUrl)} alt={t("practice.fc.own.pictureAlt", { text: own.corrected })} className="w-full max-w-sm rounded-lg border border-token" loading="lazy" />
          )}
          {own.picture === "waiting" && (
            <p data-picture="waiting" className="text-caption text-muted">{t("practice.fc.own.drawing")}</p>
          )}
        </div>
      )}
      {open ? (
        <div className="space-y-1.5">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            rows={2}
            autoFocus
            aria-label={t("practice.fc.own.placeholder", { term })}
            placeholder={t("practice.fc.own.placeholder", { term })}
            className="w-full max-w-lg rounded-lg border border-token bg-[rgb(var(--surface))] px-3 py-2 text-body"
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy || text.trim() === ""} onClick={() => void send()} className="btn-primary disabled:opacity-60">
              {busy ? t("practice.fc.own.checking") : t("practice.fc.own.check")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 text-meta hover:bg-brand-soft">
              {t("practice.fc.own.cancel")}
            </button>
          </div>
          {failed && <p className="text-caption text-danger-600" role="alert">{t(`practice.fc.own.${failed}` as const)}</p>}
          <p className="text-caption text-muted">{t("practice.fc.own.privacy")}</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void show()}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-token bg-[rgb(var(--surface))] px-3 text-meta font-medium hover:bg-brand-soft"
        >
          <PenLine size={13} aria-hidden />
          {t(own ? "practice.fc.own.change" : "practice.fc.own.open")}
        </button>
      )}
    </div>
  );
}
