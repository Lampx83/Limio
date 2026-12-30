"use client";

import { useState } from "react";
import { Volume2 } from "lucide-react";
import { LISTENING_BANDS, POST_ADJUSTMENTS, PRE_GOALS, PRE_STRATEGIES, type ListeningBand, type PreGoal, type PreStrategy } from "@feedbackme/shared-types";
import type { ListeningApi } from "./useListening";
import { Choices, Question, entries } from "./Choices";

function speak(word: string, audioUrl?: string) {
  if (audioUrl) return void new Audio(audioUrl).play().catch(() => {});
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = "en-US";
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
}

export default function PreStage({ api, onDone }: { api: ListeningApi; onDone: () => void }) {
  const { view } = api;
  const { intro, previous } = view;
  const done = view.pre;
  const [showAbout, setShowAbout] = useState(false);
  const [saw, setSaw] = useState(done?.sawTopic ?? false);
  const [activated, setActivated] = useState(done?.activatedKnowledge ?? false);
  const [goals, setGoals] = useState<PreGoal[]>(done?.goals ?? []);
  const [slow, setSlow] = useState(done?.willSlowDown ?? false);
  const [prediction, setPrediction] = useState<ListeningBand | null>(done?.prediction ?? null);
  const [strategies, setStrategies] = useState<PreStrategy[]>(done?.strategies ?? []);
  const missing = [goals.length === 0 && "mục tiêu", !prediction && "mức dự đoán", strategies.length === 0 && "chiến lược"].filter(Boolean);

  async function submit() {
    if (missing.length > 0) return;
    const ok = await api.act("pre", { action: "pre", checklist: { sawTopic: saw, activatedKnowledge: activated, goals, willSlowDown: slow, prediction, strategies } });
    if (ok) onDone();
  }

  return (
    <div className="space-y-8">
      {previous && (previous.advice || previous.adjustments.length > 0 || previous.adjustmentsOther) && (
        <section className="rounded-xl bg-[rgb(var(--surface-muted))] p-5" data-testid="listening-previous">
          <h3 className="text-h4">Mang từ bài trước sang</h3>
          {(previous.adjustments.length > 0 || previous.adjustmentsOther) && (
            <p className="mt-2 text-body">
              Bạn đã định thử: {[...previous.adjustments.map((x) => POST_ADJUSTMENTS[x]), previous.adjustmentsOther].filter(Boolean).join("; ")}.
            </p>
          )}
          {previous.advice?.items.map((i) => (
            <p key={i.code} className="mt-2 text-body">
              <strong>{i.name}.</strong> {i.text}
            </p>
          ))}
        </section>
      )}

      <section className="space-y-5">
        <p className="text-body">Look at the picture and the key words below. What is the lesson about?</p>
        <div className="grid gap-6 md:grid-cols-2 md:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {intro.imageUrl && <img src={intro.imageUrl} alt={intro.imageAlt ?? ""} className="w-full rounded-xl border border-token" />}
          <div>
            <h3 className="text-h4">Key words</h3>
            <ul className="mt-2 divide-y divide-[rgb(var(--border))]">
              {intro.keywords.map((k) => (
                <li key={k.word}>
                  <button type="button" onClick={() => speak(k.word, k.audioUrl)} className="flex min-h-11 w-full items-center gap-3 py-2 text-left hover:text-brand-700" aria-label={`Nghe từ ${k.word}`}>
                    <Volume2 size={18} aria-hidden className="shrink-0 text-muted" />
                    <span className="text-body font-medium">{k.word}</span>
                    {k.meaning && <span className="text-meta">{k.meaning}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {showAbout ? <p className="text-body font-medium">{intro.about}</p> : <button type="button" className="btn-secondary" onClick={() => setShowAbout(true)}>Xem chủ đề bài nghe</button>}
        {intro.questions.length > 0 && (
          <div>
            <h3 className="text-h4">Think about these questions before you listen</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-body">{intro.questions.map((q) => <li key={q}>{q}</li>)}</ul>
          </div>
        )}
      </section>

      <section className="space-y-5" data-testid="pre-checklist">
        <div>
          <h3 className="text-h3">Checklist Pre-listening</h3>
          <p className="mt-1 text-body">Phiếu này không tính điểm. Giáo viên của lớp xem được phiếu và kết quả của bạn để giúp bạn học.</p>
        </div>
        <fieldset disabled={!!done} className="space-y-5">
          <div>
            <Choices name="saw" columns={false} options={[["y", "Tôi đã xem từ vựng / hình ảnh chính, biết chủ đề bài nghe hôm nay"]]} value={saw ? ["y"] : []} onChange={(v) => setSaw(v.length > 0)} />
            <Choices name="activated" columns={false} options={[["y", "Tôi đã kích hoạt kiến thức nền về chủ đề"]]} value={activated ? ["y"] : []} onChange={(v) => setActivated(v.length > 0)} />
            <Choices name="slow" columns={false} options={[["y", "Tôi sẽ nghe chậm hơn bình thường nếu cần"]]} value={slow ? ["y"] : []} onChange={(v) => setSlow(v.length > 0)} />
          </div>
          <Question title="Mục tiêu của tôi hôm nay là"><Choices name="goals" options={entries(PRE_GOALS)} value={goals} onChange={setGoals} /></Question>
          <Question title="Tôi dự đoán sẽ nghe được"><Choices name="prediction" type="radio" options={entries(LISTENING_BANDS)} value={prediction ? [prediction] : []} onChange={(v) => setPrediction(v[0] ?? null)} /></Question>
          <Question title="Chiến lược tôi chọn"><Choices name="strategies" options={entries(PRE_STRATEGIES)} value={strategies} onChange={setStrategies} /></Question>
        </fieldset>
        {done ? (
          <button type="button" className="btn-primary btn-lg w-full sm:w-auto" onClick={onDone}>Đi tới phần nghe</button>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <button type="button" className="btn-primary btn-lg w-full sm:w-auto" disabled={missing.length > 0 || api.busy !== null} onClick={() => void submit()}>
              {api.busy === "pre" ? "Đang lưu…" : "Bắt đầu nghe"}
            </button>
            {missing.length > 0 && <p className="text-meta">Bạn còn cần chọn: {missing.join(", ")}.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
