"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { QrPreparation } from "@feedbackme/core-lms";
import { formatDateTime, formatTime } from "@/lib/datetime";
import { QR_ERROR_TEXT, qrRequest } from "@/lib/qrAttendance";

// Giới hạn bằng với máy chủ (core-lms/courses/qrAttendance), nơi kiểm thật.
const MAX_QUESTIONS = 20;
const MAX_OPTIONS = 6;
const DEFAULT_ADHOC_MIN = 150;
const defaultDuration = (perStudent: number) => Math.min(900, Math.max(15, 30 * perStudent));

type BankQuestion = { id: string; type: string; prompt: string };
type QuickDraft = { key: number; kind: "single" | "multi"; prompt: string; options: Array<{ label: string; isCorrect: boolean }> };

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const meetingName = (m: { seq: number | null; adhoc: boolean }) => (m.seq ? `Buổi ${m.seq}` : m.adhoc ? "Buổi điểm danh" : "Buổi học");

const filled = (q: QuickDraft) => q.options.filter((o) => o.label.trim());

function quickProblem(q: QuickDraft, index: number): string | null {
  const name = `Câu gõ nhanh ${index + 1}`;
  if (!q.prompt.trim()) return `${name}: chưa có nội dung.`;
  if (filled(q).length < 2) return `${name}: cần ít nhất hai đáp án.`;
  if (!filled(q).some((o) => o.isCorrect)) return `${name}: chọn đáp án đúng.`;
  return null;
}

export default function OpenQrForm({ prep, initialMeetingId }: { prep: QrPreparation; initialMeetingId?: string }) {
  const router = useRouter();
  const { section, choice } = prep;
  const meetings = choice.kind === "meetings" ? choice.meetings : [];
  const [meetingId, setMeetingId] = useState(
    meetings.find((m) => m.id === initialMeetingId)?.id ?? (meetings.length === 1 ? meetings[0]!.id : ""),
  );
  const [adhocMin, setAdhocMin] = useState(String(DEFAULT_ADHOC_MIN));
  const [bankId, setBankId] = useState("");
  const [search, setSearch] = useState("");
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [quick, setQuick] = useState<QuickDraft[]>([]);
  const [perStudent, setPerStudent] = useState("");
  const [durationSec, setDurationSec] = useState("");
  const [intakeMin, setIntakeMin] = useState("5");
  const [minCorrect, setMinCorrect] = useState("0");
  const [requireRescan, setRequireRescan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  const latestLoad = useRef(0);

  const total = picked.length + quick.length;
  const per = Number(perStudent) || total;

  async function loadBank(id: string, q: string) {
    const mine = ++latestLoad.current;
    if (!id) return setBankQuestions([]);
    const query = new URLSearchParams({ sectionId: section.id, bankId: id, ...(q.trim() ? { q: q.trim() } : {}) });
    const r = await qrRequest<BankQuestion[]>(`/api/qr-attendance/bank-questions?${query}`);
    if (mine !== latestLoad.current) return; // kết quả cũ về muộn
    if (r.ok) setBankQuestions(r.data);
    else setError(r.text);
  }

  const editQuick = (key: number, change: (q: QuickDraft) => QuickDraft) => setQuick((all) => all.map((q) => (q.key === key ? change(q) : q)));

  function addQuick() {
    const blank = { label: "", isCorrect: false };
    setQuick((all) => [...all, { key: nextKey.current++, kind: "single", prompt: "", options: [blank, blank] }]);
  }

  async function open() {
    const problem = quick.map(quickProblem).find(Boolean);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const r = await qrRequest<{ sessionId: string }>("/api/qr-attendance/sessions", "POST", {
      sectionId: section.id,
      ...(choice.kind === "meetings" ? { meetingId } : { adhocDurationMin: Number(adhocMin) || DEFAULT_ADHOC_MIN }),
      bankQuestionIds: picked,
      quickQuestions: quick.map((q) => ({ kind: q.kind, prompt: q.prompt.trim(), options: filled(q).map((o) => ({ label: o.label.trim(), isCorrect: o.isCorrect })) })),
      settings: {
        ...(perStudent ? { perStudent: Number(perStudent) } : {}),
        ...(durationSec ? { durationSec: Number(durationSec) } : {}),
        intakeMin: Number(intakeMin) || 5,
        minCorrect: Number(minCorrect) || 0,
        requireRescan,
      },
    });
    if (r.ok) return router.push(`/instructor/qr-attendance/${r.data.sessionId}`);
    setError(r.text);
    setBusy(false);
    if (r.error === "session_running") router.refresh();
  }

  return (
    <div className="space-y-5">
      <section className="card space-y-3 p-4">
        <h2 className="text-h4">Buổi học</h2>
        {choice.kind === "meetings" ? (
          meetings.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm">
              <input type="radio" name="meetingId" value={m.id} checked={meetingId === m.id} onChange={() => setMeetingId(m.id)} />
              {meetingName(m)} · {formatDateTime(m.startsAt)} – {formatTime(m.endsAt)}
            </label>
          ))
        ) : (
          <>
            {choice.scheduled ? (
              <div className="banner-warning flex-col text-sm">
                <p>Giờ này không trùng buổi nào trong lịch của lớp. Mở điểm danh sẽ tạo một “Buổi điểm danh” riêng bắt đầu lúc này, không tính vào số buổi của lịch.</p>
                <Link href={`/instructor/courses/${section.courseId}/sections/${section.id}?tab=lich-day`} className="font-semibold underline">
                  Mở lịch dạy của lớp
                </Link>
              </div>
            ) : (
              <p className="text-sm">Chưa có buổi nào đang diễn ra: mở điểm danh sẽ tạo một buổi bắt đầu lúc này.</p>
            )}
            {initialMeetingId && <p className="banner-warning text-sm">Buổi thầy/cô vừa chọn không diễn ra lúc này, nên kết quả không ghi vào buổi đó.</p>}
            <label className="block text-sm">
              Độ dài buổi (phút)
              <input type="number" name="adhocDurationMin" min={15} max={480} className="input mt-1 w-32" value={adhocMin} onChange={(e) => setAdhocMin(e.target.value)} />
            </label>
          </>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-h4">Câu hỏi</h2>
        <p className="text-meta">
          Đã chọn {total} câu (tối đa {MAX_QUESTIONS}). Chỉ dùng câu chấm tự động được.
        </p>
        {prep.banks.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              Ngân hàng câu hỏi
              <select
                name="bankId"
                className="input mt-1 w-full"
                value={bankId}
                onChange={(e) => {
                  setBankId(e.target.value);
                  setBankQuestions([]);
                  void loadBank(e.target.value, search);
                }}
              >
                <option value="">Chọn ngân hàng…</option>
                {prep.banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.questionCount})
                  </option>
                ))}
              </select>
            </label>
            {bankId && (
              <label className="block text-sm">
                Tìm trong nội dung câu
                <input
                  className="input mt-1 w-full"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    void loadBank(bankId, e.target.value);
                  }}
                />
              </label>
            )}
          </div>
        )}
        {bankQuestions.length > 0 && (
          <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
            {bankQuestions.map((q) => (
              <li key={q.id}>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    aria-label={`Chọn câu: ${plain(q.prompt)}`}
                    checked={picked.includes(q.id)}
                    onChange={() => setPicked((all) => (all.includes(q.id) ? all.filter((x) => x !== q.id) : [...all, q.id]))}
                  />
                  <span>{plain(q.prompt)}</span>
                </label>
              </li>
            ))}
          </ul>
        )}

        {quick.map((q, index) => (
          <fieldset key={q.key} className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Câu gõ nhanh {index + 1}</span>
              <div className="flex items-center gap-3">
                <select
                  className="input"
                  aria-label="Số đáp án đúng"
                  value={q.kind}
                  onChange={(e) =>
                    editQuick(q.key, (x) => ({ ...x, kind: e.target.value as QuickDraft["kind"], options: x.options.map((o) => ({ ...o, isCorrect: false })) }))
                  }
                >
                  <option value="single">Một đáp án đúng</option>
                  <option value="multi">Nhiều đáp án đúng</option>
                </select>
                <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => setQuick((all) => all.filter((x) => x.key !== q.key))}>
                  Bỏ câu
                </button>
              </div>
            </div>
            <textarea
              name="quickPrompt"
              className="input w-full"
              rows={2}
              placeholder="Nội dung câu hỏi"
              value={q.prompt}
              onChange={(e) => editQuick(q.key, (x) => ({ ...x, prompt: e.target.value }))}
            />
            {q.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type={q.kind === "single" ? "radio" : "checkbox"}
                  name={`correct-${q.key}`}
                  aria-label={`Đáp án đúng ${i + 1}`}
                  checked={o.isCorrect}
                  onChange={(e) =>
                    editQuick(q.key, (x) => ({
                      ...x,
                      options: x.options.map((v, j) => (j === i ? { ...v, isCorrect: e.target.checked } : x.kind === "single" ? { ...v, isCorrect: false } : v)),
                    }))
                  }
                />
                <input
                  name="optionLabel"
                  className="input w-full"
                  placeholder={`Đáp án ${i + 1}`}
                  value={o.label}
                  onChange={(e) => editQuick(q.key, (x) => ({ ...x, options: x.options.map((v, j) => (j === i ? { ...v, label: e.target.value } : v)) }))}
                />
              </div>
            ))}
            {q.options.length < MAX_OPTIONS && (
              <button
                type="button"
                className="text-sm text-brand-700 hover:underline dark:text-brand-300"
                onClick={() => editQuick(q.key, (x) => ({ ...x, options: [...x.options, { label: "", isCorrect: false }] }))}
              >
                + Thêm đáp án
              </button>
            )}
          </fieldset>
        ))}
        {total < MAX_QUESTIONS && (
          <button type="button" className="btn-secondary" onClick={addQuick}>
            + Gõ câu hỏi nhanh
          </button>
        )}
      </section>

      <section className="card grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="text-h4 sm:col-span-2">Cài đặt</h2>
        <NumberField name="perStudent" label="Mỗi sinh viên làm (số câu)" value={perStudent} placeholder={total ? String(total) : "tất cả"} min={1} max={total || 1} onChange={setPerStudent} />
        <NumberField name="durationSec" label="Thời gian làm bài (giây)" value={durationSec} placeholder={String(defaultDuration(per || 1))} min={15} max={900} onChange={setDurationSec} />
        <NumberField name="intakeMin" label="Thời gian nhận người vào (phút)" value={intakeMin} placeholder="5" min={1} max={30} onChange={setIntakeMin} />
        <NumberField name="minCorrect" label="Số câu đúng tối thiểu" hint="0: nộp kịp giờ là có mặt." value={minCorrect} placeholder="0" min={0} max={per} onChange={setMinCorrect} />
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="requireRescan" className="mt-1" checked={requireRescan} onChange={(e) => setRequireRescan(e.target.checked)} />
          <span>
            <span className="font-medium">Quét lại mã khi nộp</span>
            <span className="block text-faint">Sinh viên phải quét mã đang chiếu thêm một lần mới nộp được.</span>
          </span>
        </label>
      </section>

      {error && (
        <p role="alert" className="banner-danger">
          {error}
        </p>
      )}
      <button type="button" className="btn-primary" disabled={busy || total === 0 || total > MAX_QUESTIONS || (choice.kind === "meetings" && !meetingId)} onClick={open}>
        Mở điểm danh
      </button>
    </div>
  );
}

function NumberField({
  name,
  label,
  hint,
  value,
  placeholder,
  min,
  max,
  onChange,
}: {
  name: string;
  label: string;
  hint?: string;
  value: string;
  placeholder: string;
  min: number;
  max: number;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block text-sm">
      {label}
      <input type="number" name={name} className="input mt-1 w-full" value={value} placeholder={placeholder} min={min} max={max} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="mt-1 block text-faint">{hint}</span>}
    </label>
  );
}
