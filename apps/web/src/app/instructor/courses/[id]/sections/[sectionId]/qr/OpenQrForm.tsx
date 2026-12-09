"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { QrPreparation } from "@feedbackme/core-lms";
import { formatDateTime, formatTime } from "@/lib/datetime";
import { QR_ERROR_TEXT, qrRequest } from "@/lib/qrAttendance";
import { DURATION_SEC_RANGE, defaultDurationSec, formatMinutes } from "./qrDuration";

// Giới hạn bằng với máy chủ (core-lms/courses/qrAttendance), nơi kiểm thật.
const MAX_QUESTIONS = 20;
const MAX_OPTIONS = 6;
// Ô thời gian làm bài tính bằng phút (số lẻ được), máy chủ nhận giây.
const DURATION_MIN_RANGE = { min: DURATION_SEC_RANGE.min / 60, max: DURATION_SEC_RANGE.max / 60 };
const INTAKE_RANGE = { min: 1, max: 30 };

type NumberName = "perStudent" | "durationMin" | "intakeMin" | "minCorrect";
const NUMBER_LABELS: Record<NumberName, string> = {
  perStudent: "Mỗi sinh viên làm (số câu)",
  durationMin: "Thời gian làm bài (phút)",
  intakeMin: "Thời gian nhận người vào (phút)",
  minCorrect: "Số câu đúng tối thiểu",
};
type NumberCheck = { name: NumberName; value: string; min: number; max: number; decimal?: boolean };

/** Ô trống là "dùng mặc định"; có gõ thì phải là số (nguyên, trừ ô `decimal`) trong khoảng. */
function outOfRange({ value, min, max, decimal }: NumberCheck): boolean {
  if (value === "") return false;
  const n = Number(value);
  return !Number.isFinite(n) || (!decimal && !Number.isInteger(n)) || n < min || n > max;
}
const vi = (n: number) => String(n).replace(".", ",");

type ListedQuestion = { id: string; type: string; prompt: string };
/** Câu đã tick; `quizId` có khi câu lấy từ quiz bài học, trống là từ ngân hàng. */
type Picked = { id: string; quizId?: string };
type QuickDraft = { key: number; kind: "single" | "multi"; prompt: string; options: Array<{ label: string; isCorrect: boolean }> };

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const meetingName = (m: { seq: number | null; adhoc: boolean }) => (m.seq ? `Buổi ${m.seq}` : m.adhoc ? "Buổi điểm danh" : "Buổi học");

/** Lưu ý có khung nền (`.banner-warning` của hệ thống chỉ là chữ đỏ, dễ nhầm với lỗi). */
function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="note"
      data-notice="warning"
      className="space-y-1 rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800 dark:border-warning-700/40 dark:bg-warning-900/20 dark:text-warning-200"
    >
      {children}
    </div>
  );
}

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
    const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [listed, setListed] = useState<ListedQuestion[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [quick, setQuick] = useState<QuickDraft[]>([]);
  const [perStudent, setPerStudent] = useState("");
  const [durationMin, setDurationMin] = useState("");
  const [intakeMin, setIntakeMin] = useState("5");
  const [minCorrect, setMinCorrect] = useState("0");
  const [requireRescan, setRequireRescan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [badField, setBadField] = useState<NumberName | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  // Ô sai nằm trong Cài đặt (gấp sẵn): mở ra rồi mới đưa con trỏ tới được.
  useEffect(() => {
    if (focusTick && badField) document.getElementsByName(badField)[0]?.focus();
  }, [focusTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextKey = useRef(1);
  const latestLoad = useRef(0);

  const total = picked.length + quick.length;
  const per = Number(perStudent) || total;
  // Mọi câu từ cùng một quiz thì thời gian mặc định lấy theo giờ của quiz đó.
  const onlyQuiz = quick.length === 0 && picked.length > 0 && picked.every((p) => p.quizId && p.quizId === picked[0]!.quizId) ? prep.quizzes.find((z) => z.id === picked[0]!.quizId) : undefined;
  const defaultTime = defaultDurationSec(per || 1, onlyQuiz ?? null);
  const typedMin = Number(durationMin);
  const effectiveSec = durationMin && Number.isFinite(typedMin) ? Math.round(typedMin * 60) : defaultTime.sec;
  const settingsSummary = [
    total ? `${per} câu mỗi người` : "chưa chọn câu",
    `làm bài ${formatMinutes(effectiveSec)} phút`,
    `nhận người vào ${Number(intakeMin) || 5} phút`,
    ...(Number(minCorrect) > 0 ? [`đúng tối thiểu ${minCorrect} câu`] : []),
    ...(requireRescan ? ["quét lại mã khi nộp"] : []),
  ].join(" · ");
  const missing =
    total === 0
      ? "Chọn hoặc gõ ít nhất 1 câu hỏi."
      : total > MAX_QUESTIONS
        ? `Tối đa ${MAX_QUESTIONS} câu, đang chọn ${total}.`
        : choice.kind === "meetings" && !meetingId
          ? "Chọn buổi học ở trên."
          : null;

  const [sourceKind, sourceId = ""] = source.split(":");
  const quizId = sourceKind === "quiz" ? sourceId : undefined;
  const selectedLabel = (() => {
    const z = prep.quizzes.find((x) => `quiz:${x.id}` === source);
    if (z) return `${z.lessonTitle} · ${z.title} (${z.questionCount})`;
    const b = prep.banks.find((x) => `bank:${x.id}` === source);
    return b ? `${b.name} (${b.questionCount})` : "";
  })();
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
      { name: "perStudent", value: perStudent, min: 1, max: total },
      { name: "durationMin", value: durationMin, decimal: true, ...DURATION_MIN_RANGE },
      { name: "intakeMin", value: intakeMin, ...INTAKE_RANGE },
      { name: "minCorrect", value: minCorrect, min: 0, max: per },
    ];
    const bad = checks.find(outOfRange);
    setBadField(bad?.name ?? null);
    if (bad) {
      setSettingsOpen(true);
      setFocusTick((t) => t + 1);
      return setError(`“${NUMBER_LABELS[bad.name]}” phải là số${bad.decimal ? "" : " nguyên"} từ ${vi(bad.min)} đến ${vi(bad.max)}.`);
    }
    setBusy(true);
    setError(null);
    const r = await qrRequest<{ sessionId: string }>("/api/qr-attendance/sessions", "POST", {
      sectionId: section.id,
      ...(choice.kind === "meetings" ? { meetingId } : {}),
      bankQuestionIds: picked.filter((p) => !p.quizId).map((p) => p.id),
      ...(picked.some((p) => p.quizId) ? { quizQuestionIds: picked.filter((p) => p.quizId).map((p) => p.id) } : {}),
      quickQuestions: quick.map((q) => ({ kind: q.kind, prompt: q.prompt.trim(), options: filled(q).map((o) => ({ label: o.label.trim(), isCorrect: o.isCorrect })) })),
      settings: {
        ...(perStudent ? { perStudent: Number(perStudent) } : {}),
        // Để trống mà theo quiz thì gửi luôn số giây đã hiện ở ô, để máy chủ khỏi tính lại bằng 30 giây mỗi câu.
        ...(durationMin ? { durationSec: Math.round(Number(durationMin) * 60) } : defaultTime.fromQuiz ? { durationSec: defaultTime.sec } : {}),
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
              <Notice>
                <p>Giờ này không trùng buổi nào trong lịch của lớp. Mở điểm danh sẽ tạo một “Buổi điểm danh” riêng bắt đầu lúc này, không tính vào số buổi của lịch.</p>
                <Link href={`/instructor/courses/${section.courseId}/sections/${section.id}?tab=lich-day`} className="font-semibold underline">
                  Mở lịch dạy của lớp
                </Link>
              </Notice>
            ) : (
              <p className="text-sm">Chưa có buổi nào đang diễn ra: mở điểm danh sẽ tạo một buổi bắt đầu lúc này.</p>
            )}
            {initialMeetingId && <Notice>Buổi thầy/cô vừa chọn không diễn ra lúc này, nên kết quả không ghi vào buổi đó.</Notice>}
          </>
        )}
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="text-h4">Câu hỏi</h2>
        <p className="text-meta">
          Đã chọn {total} câu (tối đa {MAX_QUESTIONS}). Chỉ dùng câu chấm tự động được.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          {(prep.quizzes.length > 0 || prep.banks.length > 0) && (
            <label className="block min-w-0 flex-1 basis-64 text-sm">
              Nguồn câu hỏi
              <select
                name="source"
                title={source ? selectedLabel : undefined}
                className="input mt-1 w-full"
                value={source}
                onChange={(e) => changeSource(e.target.value)}
              >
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
          )}
          {total < MAX_QUESTIONS && (
            <button type="button" className="btn-secondary" onClick={addQuick}>
              + Gõ câu hỏi nhanh
            </button>
          )}
        </div>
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
        {exposed.length > 0 && (
          <Notice>
            Quiz {exposed.map((z) => `“${z.title}”`).join(", ")} chưa ẩn: sinh viên có thể làm trước và xem đáp án. Muốn tránh, ẩn quiz trong bài học.
          </Notice>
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
      </section>

      <details
        className="card group p-4"
        open={settingsOpen}
        onToggle={(e) => setSettingsOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="cursor-pointer list-none">
          <span className="text-h4">Cài đặt</span>
          <span className="ml-2 text-sm text-brand-700 group-open:hidden dark:text-brand-300">Mặc định, bấm để đổi</span>
          <span className="mt-1 block text-meta">{settingsSummary}</span>
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            name="durationMin"
            hint={`Từ ${vi(DURATION_MIN_RANGE.min)} đến ${vi(DURATION_MIN_RANGE.max)} phút (0,5 phút là 30 giây). Để trống: ${formatMinutes(defaultTime.sec)} phút, ${
              onlyQuiz && defaultTime.fromQuiz ? `theo quiz “${onlyQuiz.title}” (${formatMinutes(onlyQuiz.secPerQuestion!)} phút mỗi câu)` : "tính 30 giây mỗi câu"
            }.`}
            value={durationMin}
            placeholder={formatMinutes(defaultTime.sec)}
            {...DURATION_MIN_RANGE}
            step="any"
            invalid={badField === "durationMin"}
            onChange={editNumber("durationMin", setDurationMin)}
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
        </div>
      </details>

      {error && (
        <p role="alert" className="banner-danger">
          {error}
        </p>
      )}
      <div
        data-open-bar
        // chừa chỗ cho nút nổi: menu giảng viên (trái, dưới lg) và "Hỏi Lily" (phải)
        className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-token bg-[rgb(var(--surface))] py-3 pl-14 pr-40 lg:pl-1 xl:pr-1"
      >
        <p className={`min-w-0 flex-1 text-sm ${missing ? "text-faint" : ""}`}>
          {missing ?? `Sẵn sàng: ${total} câu${per !== total ? `, mỗi người làm ${per}` : ""}, làm bài ${formatMinutes(effectiveSec)} phút.`}
        </p>
        <button type="button" className="btn-primary" disabled={busy || missing !== null} onClick={open}>
          Mở điểm danh
        </button>
      </div>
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
  step,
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
  step?: string;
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
        step={step}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className={`mt-1 block ${invalid ? "text-danger-600" : "text-faint"}`}>{hint}</span>
    </label>
  );
}
