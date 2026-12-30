"use client";

import { useRef, useState } from "react";
import {
  LISTENING_BANDS, LISTENING_OTHER_MAX, POST_ADJUSTMENTS, POST_DIFFICULTIES, POST_EFFECTIVE, POST_ERRORS, POST_ERROR_GROUPS, POST_PROGRESS,
  type ListeningAdviceBody, type PostChecklist, type PostError,
} from "@feedbackme/shared-types";
import type { ListeningApi } from "./useListening";
import { Choices, Question, entries } from "./Choices";
import { missingParts } from "./WhileStage";

type Draft = Partial<PostChecklist> & Pick<PostChecklist, "difficulties" | "effective" | "errors" | "adjustments" | "noErrors">;
const EMPTY: Draft = { difficulties: [], effective: [], errors: [], adjustments: [], noErrors: false };

function missingAnswers(p: Draft): number[] {
  return [
    !p.mainIdea && 1, !p.attitude && 2, !p.summary && 3, !p.goalReached && 4, p.difficulties.length === 0 && 5,
    p.effective.length === 0 && !p.effectiveOther?.trim() && 6, p.errors.length === 0 && !p.noErrors && 7, p.adjustments.length === 0 && !p.adjustmentsOther?.trim() && 8,
  ].filter((x): x is number => !!x);
}

function Other({ value, onChange, label }: { value?: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-body">
      Khác:
      <input type="text" maxLength={LISTENING_OTHER_MAX} value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label} className="h-11 min-w-0 flex-1 basis-56 rounded-lg border border-token bg-[rgb(var(--surface))] px-3 text-base" />
    </label>
  );
}

export function Advice({ advice }: { advice: ListeningAdviceBody }) {
  return (
    <section className="rounded-xl border-2 border-brand-600 p-5 sm:p-6" aria-live="polite" data-testid="listening-advice">
      <h3 className="text-h3">Gợi ý cho bạn</h3>
      <p className="mt-3 text-body">{advice.observation}</p>
      {advice.items.length > 0 && <h4 className="mt-5 text-body font-semibold">Ở bài sau, bạn thử</h4>}
      <ol className="mt-2 space-y-4">
        {advice.items.map((i) => (
          <li key={i.code}>
            <p className="text-h4">{i.name}</p>
            <p className="mt-1 text-body">{i.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function PostStage({ api }: { api: ListeningApi }) {
  const { view } = api;
  const [p, setP] = useState<Draft>(view.post ?? EMPTY);
  const [editing, setEditing] = useState(!view.post);
  const [tried, setTried] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<Draft>) => setP((d) => ({ ...d, ...patch }));
  const missing = missingAnswers(p);
  const left = view.dialogues.map((d, i) => ({ n: i + 1, parts: missingParts(d) })).filter((d) => d.parts.length > 0);
  const yes = <T extends string>(name: string, options: Array<[T, string]>, value: T | undefined, on: (v: T) => void) => (
    <Choices name={name} type="radio" options={options} value={value ? [value] : []} onChange={(v) => v[0] && on(v[0])} />
  );

  async function submit() {
    setTried(true);
    if (missing.length > 0) return;
    if (await api.act("post", { action: "post", checklist: p })) {
      setEditing(false);
      top.current?.scrollIntoView({ block: "start" });
    }
  }

  return (
    <div ref={top} className="scroll-mt-24 space-y-8">
      {view.advice && !editing && <Advice advice={view.advice} />}
      {view.advice && !editing && view.adviceOutdated && (
        <div className="space-y-2">
          <p className="text-body">Bạn đã làm thêm phần nghe sau khi nhận gợi ý này.</p>
          {view.adviceLeft > 0 ? (
            <button type="button" className="btn-secondary min-h-11" disabled={api.busy !== null} onClick={() => void api.act("refresh", { action: "refresh_advice" })}>{api.busy === "refresh" ? "Đang cập nhật…" : "Cập nhật gợi ý"}</button>
          ) : (
            <p className="text-meta">Bài này đã hết số lần tạo lại gợi ý.</p>
          )}
        </div>
      )}

      <section>
        <h3 className="text-h3">Kết quả phần nghe</h3>
        {view.formTotal.total > 0 && <p className="mt-1 text-body">Lần kiểm tra đầu tiên, bạn đúng {view.formTotal.correct}/{view.formTotal.total} ô form trong {view.formTotal.dialoguesChecked} hội thoại.</p>}
        {view.formTotal.excluded > 0 && <p className="mt-1 text-body">Có {view.formTotal.excluded} hội thoại bạn đã xem lời thoại hoặc đáp án chép câu trước khi kiểm tra form, nên gợi ý không dựa vào kết quả form của các hội thoại đó.</p>}
        <table className="mt-3 w-full text-left text-body">
          <thead><tr className="border-b border-token text-sm text-muted"><th className="py-2 font-medium">Hội thoại</th><th className="py-2 text-right font-medium">Lần đầu</th><th className="py-2 text-right font-medium">Lần cuối</th></tr></thead>
          <tbody>
            {view.dialogues.map((d, i) => {
              const n = (r: Record<string, boolean> | null) => (r ? `${Object.values(r).filter(Boolean).length}/${d.formRows.length}` : "–");
              return <tr key={d.id} className="border-b border-token"><td className="py-2 pr-2">{i + 1}. {d.title}</td><td className="py-2 text-right tabular-nums">{n(d.form.first)}</td><td className="py-2 text-right tabular-nums">{n(d.form.last)}</td></tr>;
            })}
          </tbody>
        </table>
      </section>

      {editing ? (
        <section className="space-y-5" data-testid="post-checklist">
          <div>
            <h3 className="text-h3">Phiếu phản ánh Post-listening</h3>
            <p className="mt-1 text-body">Bạn hãy trả lời thật với mình. Phiếu này không tính điểm; Limio dùng nó để gợi ý cách nghe hợp với bạn. Giáo viên của lớp xem được phiếu và kết quả của bạn để giúp bạn học.</p>
          </div>
          <Question title="1. Tôi hiểu được ý chính bài nghe không?">{yes("q1", [["yes", "Có"], ["partly", "Một phần"], ["no", "Không"]], p.mainIdea, (mainIdea) => set({ mainIdea }))}</Question>
          <Question title="2. Tôi có nhận diện được thái độ / quan điểm của người nói không?">{yes("q2", [["yes", "Có"], ["unclear", "Chưa rõ"]], p.attitude, (attitude) => set({ attitude }))}</Question>
          <Question title="3. Tôi có thể tóm tắt ngắn ý chính bằng tiếng Anh không?" hint="(2–3 câu)">{yes("q3", [["yes", "Có"], ["no", "Không"]], p.summary, (summary) => set({ summary }))}</Question>
          <Question title="4. Tôi đạt được bao nhiêu % mục tiêu đã đặt?">{yes("q4", entries(LISTENING_BANDS), p.goalReached, (goalReached) => set({ goalReached }))}</Question>
          <Question title="5. Điểm khó nhất hôm nay là gì?" hint="(chọn 1–2)"><Choices name="q5" max={2} options={entries(POST_DIFFICULTIES)} value={p.difficulties} onChange={(difficulties) => set({ difficulties })} /></Question>
          <Question title="6. Chiến lược nào tôi dùng hiệu quả hôm nay?">
            <Choices name="q6" options={entries(POST_EFFECTIVE)} value={p.effective} onChange={(effective) => set({ effective })} />
            <Other label="Chiến lược hiệu quả khác" value={p.effectiveOther} onChange={(effectiveOther) => set({ effectiveOther })} />
          </Question>
          <Question title="7. Lỗi chính tôi gặp hôm nay">
            <div className="space-y-3">
              {POST_ERROR_GROUPS.map((g) => (
                <div key={g.title}>
                  <p className="px-2 text-sm font-semibold text-muted">{g.title}</p>
                  <Choices<PostError> name="q7" columns={false} options={g.items.map((k) => [k, POST_ERRORS[k]] as const)} value={p.errors} onChange={(errors) => set({ errors, noErrors: false })} />
                </div>
              ))}
              <Choices name="q7none" columns={false} options={[["none", "Hôm nay tôi không gặp lỗi nào"]]} value={p.noErrors ? ["none"] : []} onChange={(v) => set({ noErrors: v.length > 0, ...(v.length > 0 ? { errors: [] } : {}) })} />
            </div>
          </Question>
          <Question title="8. Buổi sau tôi sẽ thử điều chỉnh">
            <Choices name="q8" options={entries(POST_ADJUSTMENTS)} value={p.adjustments} onChange={(adjustments) => set({ adjustments })} />
            <Other label="Điều chỉnh khác" value={p.adjustmentsOther} onChange={(adjustmentsOther) => set({ adjustmentsOther })} />
          </Question>
          {view.previous && (
            <Question title="9. Tự đánh giá tiến bộ so với buổi trước">
              <Choices name="q9" type="radio" columns={false} options={([1, 2, 3, 4, 5] as const).map((n) => [n, `${n}. ${POST_PROGRESS[n]}`] as const)} value={p.progress ? [p.progress] : []} onChange={(v) => set({ progress: v[0] })} />
            </Question>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t border-token pt-5">
            <button type="button" className="btn-primary btn-lg w-full sm:w-auto" disabled={api.busy !== null} onClick={() => void submit()}>{api.busy === "post" ? "Đang viết gợi ý cho bạn…" : "Nộp phiếu và nhận gợi ý"}</button>
            {view.post && <button type="button" className="btn-ghost min-h-11" onClick={() => { setP(view.post!); setEditing(false); }}>Không sửa nữa</button>}
            {tried && missing.length > 0 && <p className="text-sm text-danger-600" role="alert">Bạn chưa trả lời câu {missing.join(", ")}.</p>}
            {view.post && view.adviceLeft === 0 && <p className="text-meta">Phiếu vẫn sửa được, nhưng bài này đã hết số lần tạo lại gợi ý.</p>}
          </div>
        </section>
      ) : (
        !view.postLocked && <button type="button" className="btn-secondary min-h-11" onClick={() => setEditing(true)}>Xem hoặc sửa phiếu phản ánh</button>
      )}

      {view.post && !editing && (
        <p className="text-body">
          {left.length === 0 ? "Bạn đã làm đủ các phần của bài này." : `Để hoàn thành bài, bạn còn: ${left.map((d) => `hội thoại ${d.n} (${d.parts.join(", ")})`).join("; ")}.`}
        </p>
      )}
    </div>
  );
}
