"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Mic, Square, X } from "lucide-react";
import type { ListeningPart, ListeningSheetView, ListeningView } from "@feedbackme/core-lms";
import { apiUrl } from "@/lib/apiUrl";
import { useAudioRecorder } from "@/components/useAudioRecorder";
import type { ListeningApi } from "./useListening";

type DialogueView = ListeningView["dialogues"][number];
export const dialogueDone = (d: DialogueView) => d.form.closed && d.shadowing !== null && d.dictation.closed;
export const missingParts = (d: DialogueView) => [!d.form.closed && "form", !d.shadowing && "shadowing", !d.dictation.closed && "dictation"].filter((x): x is string => !!x);

const SPEEDS = [0.75, 1] as const;
function Player({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed]);
  return (
    <div className="sticky top-[7.75rem] z-10 flex flex-wrap items-center gap-2 lg:top-20 rounded-xl border border-token bg-[rgb(var(--surface))] p-2 shadow-card sm:p-3">
      {/* Đặt lại tốc độ khi phát: một số trình duyệt trả về 1× sau khi nạp tệp. */}
      <audio ref={ref} controls preload="metadata" src={src} aria-label={title} className="h-11 min-w-0 flex-1 basis-40" onPlay={(e) => { e.currentTarget.playbackRate = speed; }} />
      <div className="flex gap-1" role="group" aria-label="Tốc độ nghe">
        {SPEEDS.map((s) => (
          <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} className={`h-11 min-w-12 rounded-lg border px-2 sm:px-3 text-sm font-semibold tabular-nums ${speed === s ? "border-brand-600 bg-brand-600 text-white" : "border-token hover:bg-[rgb(var(--surface-muted))]"}`}>
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}

const count = (r: Record<string, boolean> | null) => Object.values(r ?? {}).filter(Boolean).length;
const toJudge = (s: ListeningSheetView) => Object.values(s.judged).filter((j) => j.verdict === "pending").length;

/** Ô trả lời bằng ý mà máy không so được: hiện câu mẫu để người học tự kết luận, không báo sai. */
function Judge({ api, d, id }: { api: ListeningApi; d: DialogueView; id: string }) {
  const j = d.form.judged[id];
  if (!j) return null;
  const say = (right: boolean) => void api.act(`judge:${d.id}:${id}`, { action: "judge", dialogueId: d.id, rowId: id, right });
  return (
    <div className="mt-2 space-y-2 text-sm">
      <p>Câu mẫu: <strong>{j.sample}</strong></p>
      {j.verdict === "pending" ? (
        <>
          <p className="text-muted">Limio chưa chắc câu của bạn có cùng ý hay không. Bạn hãy so với câu mẫu rồi chọn.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary min-h-11" disabled={api.busy !== null} onClick={() => say(true)}>Ý của tôi đúng</button>
            <button type="button" className="btn-secondary min-h-11" disabled={api.busy !== null} onClick={() => say(false)}>Tôi nghe sai</button>
          </div>
        </>
      ) : (
        <p className="text-muted">{j.verdict === "right" ? "Bạn đã chọn: ý của bạn đúng." : "Ở lần đầu bạn chưa nghe đúng ý này."}</p>
      )}
    </div>
  );
}

/** Kết quả và nút kiểm tra, dùng chung cho form và dictation. */
function SheetFooter({ api, d, part, sheet, total }: { api: ListeningApi; d: DialogueView; part: ListeningPart; sheet: ListeningSheetView; total: number }) {
  const key = `check:${d.id}:${part}`;
  const waiting = toJudge(sheet);
  const note = waiting > 0 && <p className="text-body">Còn {waiting} ô chờ bạn so với câu mẫu. Các ô này chưa tính là đúng hay sai.</p>;
  if (sheet.closed) {
    return (
      <div className="space-y-2">
      <p className="text-body font-medium" role="status">
        {sheet.checks > 1 ? `Lần đầu ${count(sheet.first)}/${total}, bây giờ ${count(sheet.last)}/${total}.` : `Bạn đúng ${count(sheet.last)}/${total}.`}
      </p>
      {note}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {sheet.checks === 1 && (
        <p className="text-body" role="status">
          Bạn đúng <strong>{count(sheet.last)}/{total}</strong>. Hãy nghe lại chỗ sai và sửa, rồi kiểm tra lần nữa để xem đáp án.
        </p>
      )}
      {note}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-primary min-h-11" disabled={api.busy !== null} onClick={() => void api.check(d.id, part)}>
          {api.busy === key ? "Đang kiểm tra…" : sheet.checks === 0 ? "Kiểm tra" : "Kiểm tra lại"}
        </button>
        <button type="button" className="btn-ghost min-h-11" disabled={api.busy !== null} onClick={() => void api.check(d.id, part, true)}>Xem đáp án</button>
      </div>
    </div>
  );
}

function Field({ api, d, part, id, label, sheet, idea }: { api: ListeningApi; d: DialogueView; part: ListeningPart; id: string; label: string; sheet: ListeningSheetView; idea?: boolean }) {
  const verdict = sheet.judged[id]?.verdict;
  const locked = sheet.closed || verdict === "right" || verdict === "pending";
  const value = api.valuesOf(d.id, part)[id] ?? "";
  // Sửa ô sau lần kiểm tra đầu thì bỏ dấu cũ của ô đó: dấu nói về câu trả lời trước.
  const mark = verdict === "pending" ? undefined : sheet.last && (sheet.closed || value === (sheet.values[id] ?? "")) ? sheet.last[id] : undefined;
  const wrong = mark === false;
  return (
    <span className="inline-flex min-w-0 flex-1 basis-48 items-center gap-2">
      <input
        type="text"
        value={value}
        readOnly={locked}
        placeholder={idea && !locked ? "Viết ngắn ý bạn nghe được" : undefined}
        onChange={(e) => api.type(d.id, part, id, e.target.value)}
        aria-label={label}
        aria-invalid={wrong || undefined}
        maxLength={300}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={`h-11 w-full min-w-0 rounded-lg border bg-[rgb(var(--surface))] px-3 text-base focus:outline-none focus:ring-2 focus:ring-brand-500 ${mark === true ? "border-success-600" : wrong ? "border-danger-600" : "border-token"}`}
      />
      {mark === true && <Check size={20} className="shrink-0 text-success-700" aria-label="Đúng" />}
      {wrong && <X size={20} className="shrink-0 text-danger-600" aria-label="Chưa đúng" />}
    </span>
  );
}

const Key = ({ sheet, id }: { sheet: ListeningSheetView; id: string }) =>
  sheet.keys && sheet.last?.[id] === false ? <p className="mt-1 text-sm">Đáp án: <strong>{sheet.keys[id]}</strong></p> : null;

function Shadowing({ api, d }: { api: ListeningApi; d: DialogueView }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [unsent, setUnsent] = useState<File | null>(null);
  const uploading = api.busy === `shadow:${d.id}`;
  const rec = useAudioRecorder({ onRecorded: (file) => void upload(file) });
  async function upload(file: File) {
    const ok = await api.uploadRecording(d.id, file);
    setUnsent(ok ? null : file);
    if (ok) setVersion((v) => v + 1);
  }
  const toggle = async () => {
    // Lời thoại chỉ được gửi về khi người học bấm xem lần đầu.
    if (!open && !d.transcript && !(await api.act(`transcript:${d.id}`, { action: "open_transcript", dialogueId: d.id }))) return;
    setOpen(!open);
  };
  return (
    <div className="space-y-4">
      <p className="text-body">Listen to the audio carefully and look at the transcript. After each sentence, pause the audio and repeat the sentence exactly (same pronunciation, stress and intonation).</p>
      <button type="button" className="btn-secondary min-h-11" aria-expanded={open} disabled={api.busy !== null} onClick={() => void toggle()}>{open ? "Ẩn lời thoại" : "Xem lời thoại"}</button>
      {!open && !d.transcript && d.form.checks === 0 && <p className="text-meta">Bạn nên kiểm tra form ở Exercise 1 trước khi xem lời thoại. Nếu bạn xem trước, gợi ý cuối bài sẽ không dựa vào kết quả form của hội thoại này.</p>}
      {open && d.transcript && (
        <dl className="space-y-2 rounded-xl bg-[rgb(var(--surface-muted))] p-4" data-testid="transcript">
          {d.transcript.map((l, i) => (
            <div key={i} className="sm:flex sm:gap-3">
              <dt className="shrink-0 text-sm font-semibold text-muted sm:w-28 sm:pt-0.5">{l.speaker}</dt>
              <dd className="text-body">{l.text}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {rec.state === "recording" ? (
          <button type="button" className="btn-danger min-h-11" onClick={rec.stop}><Square size={16} aria-hidden /> Dừng ghi ({rec.seconds} giây)</button>
        ) : (
          <button type="button" className="btn-primary min-h-11" disabled={api.busy !== null} onClick={() => void rec.start()}><Mic size={16} aria-hidden /> {uploading ? "Đang lưu…" : d.shadowing === "recorded" ? "Ghi lại" : "Ghi âm"}</button>
        )}
        {!d.shadowing && rec.state !== "recording" && (
          <button type="button" className="btn-ghost min-h-11" disabled={api.busy !== null} onClick={() => void api.act(`shadow:${d.id}`, { action: "shadow_self", dialogueId: d.id })}>Tôi đã đọc theo (không có micro)</button>
        )}
        {unsent && <button type="button" className="btn-secondary min-h-11" disabled={api.busy !== null} onClick={() => void upload(unsent)}>Gửi lại bản ghi</button>}
      </div>
      {rec.error && <p className="text-sm text-danger-600" role="alert">{rec.error}</p>}
      {d.shadowing === "recorded" && (
        <div>
          <p className="text-meta">Nghe lại giọng của bạn. Chỉ bạn nghe được bản ghi này.</p>
          <audio controls preload="none" className="mt-1 h-11 w-full max-w-md" src={apiUrl(`/api/listening/${api.view.contentItemId}/recording/${d.id}?v=${version}`)} aria-label="Bản ghi shadowing của bạn" />
        </div>
      )}
      {d.shadowing === "self_reported" && <p className="text-meta">Đã ghi nhận bạn đọc theo. Bạn vẫn có thể ghi âm để nghe lại giọng mình.</p>}
    </div>
  );
}

function Exercise({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-t border-token pt-6">
      <h4 className="text-h4">Exercise {n}: {title}</h4>
      {children}
    </section>
  );
}

function Dialogue({ api, d }: { api: ListeningApi; d: DialogueView }) {
  return (
    <div className="space-y-6">
      <Player src={apiUrl(d.audioUrl)} title={d.title} />
      <Exercise n={1} title="Complete the form">
        <p className="text-body">Listen and complete the form with the correct information. Ô nào không nghe được, bạn cứ để trống.</p>
        <div className="divide-y divide-[rgb(var(--border))] rounded-xl border border-token px-4">
          {d.formRows.map((r) => (
            <div key={r.id} className="py-3 sm:flex sm:items-start sm:gap-4">
              <p className="mb-1 text-sm font-semibold sm:mb-0 sm:w-40 sm:shrink-0 sm:pt-3">{r.label}</p>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body">
                  {r.before && <span>{r.before}</span>}
                  <Field api={api} d={d} part="form" id={r.id} label={r.label} sheet={d.form} idea={r.idea} />
                  {r.after && <span>{r.after}</span>}
                </div>
                {d.form.judged[r.id] ? <Judge api={api} d={d} id={r.id} /> : <Key sheet={d.form} id={r.id} />}
              </div>
            </div>
          ))}
        </div>
        <SheetFooter api={api} d={d} part="form" sheet={d.form} total={d.formRows.length} />
      </Exercise>
      <Exercise n={2} title="Listen, look at the transcript and repeat">
        {/* key: chuyển xong phần này thì lời thoại tự gập để không nhìn thấy câu cần chép ở Exercise 3. */}
        <Shadowing key={d.shadowing ? "done" : "todo"} api={api} d={d} />
      </Exercise>
      <Exercise n={3} title="Dictation">
        <p className="text-body">Listen and write the {d.dictationIds.length} questions. After each question, pause the audio and write it exactly.</p>
        <ol className="space-y-3">
          {d.dictationIds.map((id, i) => (
            <li key={id} className="flex items-start gap-3">
              <span className="w-5 shrink-0 pt-3 text-right text-sm font-semibold tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex"><Field api={api} d={d} part="dictation" id={id} label={`Câu ${i + 1}`} sheet={d.dictation} /></div>
                <Key sheet={d.dictation} id={id} />
              </div>
            </li>
          ))}
        </ol>
        <SheetFooter api={api} d={d} part="dictation" sheet={d.dictation} total={d.dictationIds.length} />
      </Exercise>
    </div>
  );
}

export default function WhileStage({ api, onPost }: { api: ListeningApi; onPost: () => void }) {
  const { dialogues } = api.view;
  const [current, setCurrent] = useState(() => (dialogues.find((d) => !dialogueDone(d)) ?? dialogues[0]!).id);
  const top = useRef<HTMLDivElement>(null);
  const index = dialogues.findIndex((d) => d.id === current);
  const d = dialogues[index]!;
  const next = dialogues[index + 1];
  const go = (id: string) => {
    setCurrent(id);
    top.current?.scrollIntoView({ block: "start" });
  };
  return (
    <div ref={top} className="scroll-mt-24 space-y-6">
      <nav aria-label="Hội thoại" className="grid grid-cols-6 gap-2">
        {dialogues.map((x, i) => (
          <button key={x.id} type="button" onClick={() => go(x.id)} aria-current={x.id === current || undefined} aria-label={`Hội thoại ${i + 1}: ${x.title}${dialogueDone(x) ? ", đã xong" : ""}`} className={`flex h-11 items-center justify-center gap-1 rounded-lg border text-sm font-semibold tabular-nums ${x.id === current ? "border-brand-600 bg-brand-600 text-white" : "border-token hover:bg-[rgb(var(--surface-muted))]"}`}>
            {i + 1}
            {dialogueDone(x) && <Check size={16} aria-hidden />}
          </button>
        ))}
      </nav>
      <h3 className="text-h3">Hội thoại {index + 1}: {d.title}</h3>
      <Dialogue key={d.id} api={api} d={d} />
      <div className="flex flex-wrap items-center gap-3 border-t border-token pt-6">
        {next && <button type="button" className={`${dialogueDone(d) ? "btn-primary" : "btn-secondary"} min-h-11`} onClick={() => go(next.id)}>Sang hội thoại {index + 2}</button>}
        {api.view.postOpen && <button type="button" className={`${next ? "btn-ghost" : "btn-primary"} min-h-11`} onClick={onPost}>Tới phiếu Post-listening</button>}
        {missingParts(d).length > 0 && <p className="text-meta">Hội thoại này còn: {missingParts(d).join(", ")}.</p>}
      </div>
    </div>
  );
}
