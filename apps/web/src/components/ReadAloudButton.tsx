"use client";

import { useState } from "react";
import { Mic, Square } from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import { useT } from "@/lib/i18n/client";
import { useAudioRecorder } from "./useAudioRecorder";

const MAX_SECONDS = 20;

export interface ReadAloudView {
  matched: number;
  total: number;
  heard: string;
  words: Array<{ word: string; heard: boolean }>;
}

/** Câu ví dụ sau khi máy nghe: từ nghe được để xanh, từ không nghe ra gạch chân đỏ (kèm chữ ẩn cho trình đọc màn hình). */
export function ReadAloudResultView({ result }: { result: ReadAloudView }) {
  const t = useT();
  return (
    <div className="space-y-1" role="status">
      <p className="text-body">
        {result.words.map((w, i) => (
          <span key={i}>
            <span data-heard={w.heard} className={w.heard ? "font-medium text-success-700" : "text-danger-600 underline decoration-wavy underline-offset-4"}>
              {w.word}
            </span>
            {!w.heard && <span className="sr-only"> ({t("practice.fc.say.missed")})</span>}{" "}
          </span>
        ))}
      </p>
      <p className="text-caption text-muted">{t("practice.fc.say.score", { n: `${result.matched}/${result.total}` })}</p>
      <p className="text-caption text-muted">{t("practice.fc.say.heard", { text: result.heard })}</p>
    </div>
  );
}

/** «Nói thử» câu ví dụ của một thẻ từ. */
export default function ReadAloudButton({ contentItemId, itemId }: { contentItemId: string; itemId: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReadAloudView | null>(null);
  const [failed, setFailed] = useState<"quota" | "silent" | "failed" | null>(null);
  const rec = useAudioRecorder({ maxSeconds: MAX_SECONDS, onRecorded: (file) => void send(file) });
  const recording = rec.state === "recording";

  async function send(file: File) {
    setBusy(true);
    setFailed(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(apiUrl(`/api/contents/${contentItemId}/read-aloud/${encodeURIComponent(itemId)}`), { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as (ReadAloudView & { error?: string }) | null;
      if (res.ok && body) setResult(body);
      else setFailed(res.status === 429 ? "quota" : body?.error === "no_speech" ? "silent" : "failed");
    } catch {
      setFailed("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    // Hàng thẻ từ bấm vào là phát âm thanh: không để cú bấm ở đây lọt lên hàng.
    <div data-read-aloud className="space-y-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (recording) return rec.stop();
          setResult(null);
          setFailed(null);
          void rec.start();
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-token bg-[rgb(var(--surface))] px-3 text-meta font-medium hover:bg-brand-soft disabled:opacity-60"
      >
        {recording ? <Square size={13} aria-hidden /> : <Mic size={13} aria-hidden />}
        {recording ? t("practice.fc.say.stop", { s: rec.seconds }) : busy ? t("practice.fc.say.checking") : t(result ? "practice.fc.say.again" : "practice.fc.say.start")}
      </button>
      {result && <ReadAloudResultView result={result} />}
      {(rec.error || failed) && (
        <p className="text-caption text-danger-600" role="alert">{rec.error ?? t(`practice.fc.say.${failed!}` as const)}</p>
      )}
      {(result || recording) && <p className="text-caption text-muted">{t("practice.fc.say.privacy")}</p>}
    </div>
  );
}
