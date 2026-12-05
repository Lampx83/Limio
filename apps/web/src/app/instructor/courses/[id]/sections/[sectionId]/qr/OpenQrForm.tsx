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
const ADHOC_RANGE = { min: 15, max: 480 };
const DURATION_RANGE = { min: 15, max: 900 };
const INTAKE_RANGE = { min: 1, max: 30 };

type NumberName = "adhocDurationMin" | "perStudent" | "durationSec" | "intakeMin" | "minCorrect";
const NUMBER_LABELS: Record<NumberName, string> = {
  adhocDurationMin: "Độ dài buổi (phút)",
  perStudent: "Mỗi sinh viên làm (số câu)",
  durationSec: "Thời gian làm bài (giây)",
  intakeMin: "Thời gian nhận người vào (phút)",
  minCorrect: "Số câu đúng tối thiểu",
};
type NumberCheck = { name: NumberName; value: string; min: number; max: number };

/** Ô trống là "dùng mặc định"; có gõ thì phải là số nguyên trong khoảng. */
function outOfRange({ value, min, max }: NumberCheck): boolean {
  if (value === "") return false;
  const n = Number(value);
  return !Number.isInteger(n) || n < min || n > max;
}
const defaultDuration = (perStudent: number) => Math.min(900, Math.max(15, 30 * perStudent));

type ListedQuestion = { id: string; type: string; prompt: string };
/** Câu đã tick; `quizId` có khi câu lấy từ quiz bài học, trống là từ ngân hàng. */
type Picked = { id: string; quizId?: string };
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
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [listed, setListed] = useState<ListedQuestion[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [quick, setQuick] = useState<QuickDraft[]>([]);
  const [perStudent, setPerStudent] = useState("");
  const [durationSec, setDurationSec] = useState("");
  const [intakeMin, setIntakeMin] = useState("5");
  const [minCorrect, setMinCorrect] = useState("0");
  const [requireRescan, setRequireRescan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [badField, setBadField] = useState<NumberName | null>(null);
  const [busy, setBusy] = useState(false);
  const nextKey = useRef(1);
  const latestLoad = useRef(0);

  const total = picked.length + quick.length;
  const per = Number(perStudent) || total;

  const [sourceKind, sourceId = ""] = source.split(":");
  const quizId = sourceKind === "quiz" ? sourceId : undefined;
  const needle = search.trim().toLowerCase();
  // Ngân hàng lọc ở máy chủ; câu quiz đã tải đủ nên lọc ngay trên máy.
  const shown = quizId ? listed.filter((q) => plain(q.prompt).toLowerCase().includes(needle)) : listed;
  const isPicked = (id: string) => picked.some((p) => p.id === id);
  const allShownPicked = shown.length > 0 && shown.every((q) => isPicked(q.id));
  const exposed = prep.quizzes.filter((z) => !z.hidden && (z.id === quizId || picked.some((p) => p.quizId === z.id)));

  async function loadSource(value: string, q: string) {
    const mine = ++latestLoad.current;
    const [kind, id = ""] = value.split(":");
    if (!id) return;
    if (kind === "quiz") {
      const r = await qrRequest<{ questions: ListedQuestion[]; skipped: number }>(
        `/api/qr-attendance/quiz-questions?${new URLSearchParams({ sectionId: section.id, quizId: id })}`,
      );
      if (mine !== latestLoad.current) return; // kết quả cũ về muộn
      if (!r.ok) return setError(r.text);
      setListed(r.data.questions);
      return setSkipped(r.data.skipped);
    }
    const query = new URLSearchParams({ sectionId: section.id, bankId: id, ...(q.trim() ? { q: q.trim() } : {}) });
    const r = await qrRequest<ListedQuestion[]>(`/api/qr-attendance/bank-questions?${query}`);
    if (mine !== latestLoad.current) return;
    if (r.ok) setListed(r.data);
    else setError(r.text);
  }

  function changeSource(value: string) {
    setSource(value);
    setSearch("");
    setListed([]);
    setSkipped(0);
    void loadSource(value, "");
  }

  const toggle = (id: string) => setPicked((all) => (all.some((p) => p.id === id) ? all.filter((p) => p.id !== id) : [...all, { id, quizId }]));

  /** Tick mọi câu đang liệt kê cho tới khi đủ số tối đa; đã tick hết thì bỏ các câu đó. */
  function toggleAll() {
    if (allShownPicked) return setPicked((all) => all.filter((p) => !shown.some((q) => q.id === p.id)));
    const room = Math.max(0, MAX_QUESTIONS - total);
    const added = shown.filter((q) => !isPicked(q.id)).slice(0, room);
    setPicked((all) => [...all, ...added.map((q) => ({ id: q.id, quizId }))]);
  }

  const editQuick = (key: number, change: (q: QuickDraft) => QuickDraft) => setQuick((all) => all.map((q) => (q.key === key ? change(q) : q)));

  function addQuick() {
    const blank = { label: "", isCorrect: false };
    setQuick((all) => [...all, { key: nextKey.current++, kind: "single", prompt: "", options: [blank, blank] }]);
  }

  /** Gõ lại vào ô đang bị báo sai thì thôi báo. */
  const editNumber = (name: NumberName, set: (v: string) => void) => (v: string) => {
    set(v);
    if (badField !== name) return;
    setBadField(null);
    setError(null);
  };

  async function open() {
    const problem = quick.map(quickProblem).find(Boolean);
    if (problem) return setError(problem);
    const checks: NumberCheck[] = [
      ...(choice.kind === "adhoc" ? [{ name: "adhocDurationMin" as const, value: adhocMin, ...ADHOC_RANGE }] : []),
      { name: "perStudent", value: perStudent, min: 1, max: total },
      { name: "durationSec", value: durationSec, ...DURATION_RANGE },
      { name: "intakeMin", value: intakeMin, ...INTAKE_RANGE },
      { name: "minCorrect", value: minCorrect, min: 0, max: per },
    ];
    const bad = checks.find(outOfRange);
    setBadField(bad?.name ?? null);
    if (bad) {
      document.getElementsByName(bad.name)[0]?.focus();
      return setError(`“${NUMBER_LABELS[bad.name]}” phải là số nguyên từ ${bad.min} đến ${bad.max}.`);
    }
    setBusy(true);
    setError(null);
    const r = await qrRequest<{ sessionId: string }>("/api/qr-attendance/sessions", "POST", {
      sectionId: section.id,
      ...(choice.kind === "meetings" ? { meetingId } : { adhocDurationMin: Number(adhocMin) || DEFAULT_ADHOC_MIN }),
      bankQuestionIds: picked.filter((p) => !p.quizId).map((p) => p.id),
      ...(picked.some((p) => p.quizId) ? { quizQuestionIds: picked.filter((p) => p.quizId).map((p) => p.id) } : {}),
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
            <NumberField
              name="adhocDurationMin"
              hint={`Từ ${ADHOC_RANGE.min} đến ${ADHOC_RANGE.max} phút.`}
              value={adhocMin}
              placeholder={String(DEFAULT_ADHOC_MIN)}
              {...ADHOC_RANGE}
              narrow
              invalid={badField === "adhocDurationMin"}
              onChange={editNumber("adhocDurationMin", setAdhocMin)}
            />
          </>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-h4">Câu hỏi</h2>
        <p className="text-meta">
          Đã chọn {total} câu (tối đa {MAX_QUESTIONS}). Chỉ dùng câu chấm tự động được.
        </p>
        {(prep.quizzes.length > 0 || prep.banks.length > 0) && (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              Nguồn câu hỏi
              <select name="source" className="input mt-1 w-full" value={source} onChange={(e) => changeSource(e.target.value)}>
                <option value="">Chọn nguồn…</option>
                {prep.quizzes.length > 0 && (
                  <optgroup label="Quiz trong bài học">
                    {prep.quizzes.map((z) => (
                      <option key={z.id} value={`quiz:${z.id}`}>
                        {z.lessonTitle} · {z.title} ({z.questionCount})
                      </option>
                    ))}
                  </optgroup>
                )}
                {prep.banks.length > 0 && (
                  <optgroup label="Ngân hàng câu hỏi">
                    {prep.banks.map((b) => (
                      <option key={b.id} value={`bank:${b.id}`}>
                        {b.name} ({b.questionCount})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            {source && (
              <label className="block text-sm">
                Tìm trong nội dung câu
                <input
                  name="search"
                  className="input mt-1 w-full"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (!quizId) void loadSource(source, e.target.value);
                  }}
                />
              </label>
            )}
          </div>
        )}
        {exposed.length > 0 && (
          <p className="banner-warning text-sm">
            Quiz {exposed.map((z) => `“${z.title}”`).join(", ")} chưa ẩn: sinh viên có thể làm trước và xem đáp án. Muốn tránh, ẩn quiz trong bài học.
          </p>
        )}
        {quizId && skipped > 0 && <p className="text-faint text-sm">Bỏ qua {skipped} câu không dùng được (tự luận, trả lời ngắn, câu nghe…).</p>}
        {shown.length > 0 && (
          <div className="space-y-2">
            <button type="button" className="btn-secondary btn-sm" disabled={!allShownPicked && total >= MAX_QUESTIONS} onClick={toggleAll}>
              {allShownPicked ? "Bỏ chọn" : "Chọn tất cả"}
            </button>
            <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              {shown.map((q) => (
                <li key={q.id}>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" aria-label={`Chọn câu: ${plain(q.prompt)}`} checked={isPicked(q.id)} onChange={() => toggle(q.id)} />
                    <span>{plain(q.prompt)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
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
        <NumberField
          name="perStudent"
          hint={total ? `Tối đa ${total} (số câu đã chọn). Để trống: làm tất cả.` : "Để trống: làm tất cả câu đã chọn."}
          value={perStudent}
          placeholder={total ? String(total) : "tất cả"}
          min={1}
          max={total || 1}
          invalid={badField === "perStudent"}
          onChange={editNumber("perStudent", setPerStudent)}
        />
        <NumberField
          name="durationSec"
          hint={`Từ ${DURATION_RANGE.min} đến ${DURATION_RANGE.max} giây. Để trống: 30 giây mỗi câu.`}
          value={durationSec}
          placeholder={String(defaultDuration(per || 1))}
          {...DURATION_RANGE}
          invalid={badField === "durationSec"}
          onChange={editNumber("durationSec", setDurationSec)}
        />
        <NumberField
          name="intakeMin"
          hint={`Từ ${INTAKE_RANGE.min} đến ${INTAKE_RANGE.max} phút.`}
          value={intakeMin}
          placeholder="5"
          {...INTAKE_RANGE}
          invalid={badField === "intakeMin"}
          onChange={editNumber("intakeMin", setIntakeMin)}
        />
        <NumberField
          name="minCorrect"
          hint="0: nộp kịp giờ là có mặt. Tối đa bằng số câu mỗi người làm."
          value={minCorrect}
          placeholder="0"
          min={0}
          max={per}
          invalid={badField === "minCorrect"}
          onChange={editNumber("minCorrect", setMinCorrect)}
        />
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
  hint,
  value,
  placeholder,
  min,
  max,
  narrow,
  invalid,
  onChange,
}: {
  name: NumberName;
  hint: string;
  value: string;
  placeholder: string;
  min: number;
  max: number;
  narrow?: boolean;
  invalid: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block text-sm">
      {NUMBER_LABELS[name]}
      <input
        type="number"
        name={name}
        className={`input mt-1 block ${narrow ? "w-32" : "w-full"} ${invalid ? "!border-danger-600" : ""}`}
        aria-invalid={invalid || undefined}
        value={value}
        placeholder={placeholder}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className={`mt-1 block ${invalid ? "text-danger-600" : "text-faint"}`}>{hint}</span>
    </label>
  );
}
