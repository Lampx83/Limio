"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { QrStudentState } from "@feedbackme/core-lms";
import ExamQuestion, { type AnswerValue } from "@/components/exam/ExamQuestion";
import { qrClock, qrRequest } from "@/lib/qrAttendance";
import InPageScanner from "./InPageScanner";

const POLL_MS = 5000;
const RETRY_MS = 3000;
const TYPING_DELAY_MS = 500;
/** Dạng câu gõ chữ: đợi ngừng gõ (hoặc rời ô) mới lưu. */
const TYPED = new Set<string>(["gap_fill", "numerical"]);

const DONE_TEXT: Record<"present" | "late" | "conflict" | "not_submitted", string> = {
  present: "Đã ghi có mặt",
  late: "Đã ghi có mặt (muộn)",
  conflict: "Đã nhận bài. Giảng viên đang ghi bạn khác trạng thái, hãy báo giảng viên.",
  not_submitted: "Chưa nộp, báo giảng viên",
};

type Answers = Record<string, AnswerValue>;

export default function QrStudent({ sessionId, errorText }: { sessionId: string; errorText?: string }) {
  const api = `/api/qr-attendance/sessions/${sessionId}`;
  const [loaded, setLoaded] = useState<{ view: QrStudentState; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [blocked, setBlocked] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(errorText ?? null);
  const [answers, setAnswers] = useState<Answers>({});
  const [unsaved, setUnsaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const current = useRef<Answers>({});
  /** Câu chưa lưu được lên máy chủ. */
  const pending = useRef(new Map<string, AnswerValue>());
  const timers = useRef<{ typing?: ReturnType<typeof setTimeout>; retry?: ReturnType<typeof setTimeout> }>({});
  const saving = useRef(false);
  const seeded = useRef(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    const r = await qrRequest<QrStudentState>(`${api}/me`);
    if (mine !== latest.current) return; // câu trả lời cũ về muộn
    if (!r.ok) {
      if (r.status >= 400 && r.status < 500 && r.status !== 429) setBlocked(r.text);
      return;
    }
    setBlocked(null);
    // Chỉ lấy câu trả lời của máy chủ một lần; về sau máy này mới là bản mới nhất.
    if (r.data.state === "working" && !seeded.current) {
      seeded.current = true;
      current.current = r.data.answers as Answers;
      setAnswers(current.current);
    }
    setLoaded({ view: r.data, at: Date.now() });
    setNow(Date.now());
  }, [api]);

  const flush = useCallback(async () => {
    clearTimeout(timers.current.typing);
    clearTimeout(timers.current.retry);
    if (saving.current) return;
    saving.current = true;
    while (pending.current.size > 0) {
      const [questionId, answer] = pending.current.entries().next().value as [string, AnswerValue];
      const r = await qrRequest(`${api}/answers`, "PUT", { questionId, answer });
      if (r.ok) {
        if (pending.current.get(questionId) === answer) pending.current.delete(questionId);
        setUnsaved(false);
      } else if (r.status === 0 || r.status === 429 || r.status >= 500) {
        setUnsaved(true);
        timers.current.retry = setTimeout(() => void flush(), RETRY_MS);
        break;
      } else {
        pending.current.clear();
        setUnsaved(false);
        setNotice(r.text);
        void load();
      }
    }
    saving.current = false;
  }, [api, load]);

  const view = loaded?.view;
  const finished = view?.state === "done";
  const elapsed = loaded ? Math.max(0, now - loaded.at) : 0;
  const remaining = view?.state === "working" ? view.remainingMs - elapsed : 0;
  const expired = view?.state === "working" && remaining <= 0;

  useEffect(() => {
    void load();
    const stored = timers.current;
    return () => {
      clearTimeout(stored.typing);
      clearTimeout(stored.retry);
    };
  }, [load]);

  useEffect(() => {
    if (finished) return;
    const poll = setInterval(() => void load(), POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", back);
    };
  }, [finished, load]);

  // Hết giờ: hỏi lại liền để thấy kết quả máy chủ vừa chốt.
  useEffect(() => {
    if (expired) void load();
  }, [expired, now, load]);

  function answer(questionId: string, type: string, value: AnswerValue) {
    current.current = { ...current.current, [questionId]: value };
    setAnswers(current.current);
    pending.current.set(questionId, value);
    clearTimeout(timers.current.typing);
    if (TYPED.has(type)) timers.current.typing = setTimeout(() => void flush(), TYPING_DELAY_MS);
    else void flush();
  }

  async function start() {
    setBusy(true);
    setNotice(null);
    const r = await qrRequest(`${api}/start`, "POST");
    if (!r.ok) setNotice(r.text);
    await load();
    setBusy(false);
  }

  async function submit() {
    setBusy(true);
    setNotice(null);
    const sent = Object.fromEntries(Object.entries(current.current).filter(([, v]) => v !== null));
    const r = await qrRequest(`${api}/submit`, "POST", { answers: sent });
    if (!r.ok && (r.status === 0 || r.status >= 500)) {
      setNotice("Mất kết nối. Câu trả lời vẫn còn trên máy, bấm Nộp lại.");
    } else {
      if (r.ok) {
        pending.current.clear();
        setUnsaved(false);
      } else setNotice(r.text);
      await load();
    }
    setBusy(false);
  }

  if (blocked) return <p className="banner-warning mt-4">{blocked}</p>;
  if (!view) return <p className="text-meta mt-4">Đang tải…</p>;

  const banner = notice && !finished && (
    <p role="alert" className="banner-warning mt-4">
      {notice}
    </p>
  );

  if (view.state !== "working") {
    return (
      <div className="mt-4 space-y-4">
        {banner}
        {view.state === "ready" && (
          <>
            <div className="card space-y-2 p-4">
              <p className="font-medium">{view.sectionName}</p>
              <p>
                {view.questionCount} câu · {view.durationSec} giây
              </p>
              {view.requireRescan && <p>Khi nộp phải quét lại mã đang chiếu.</p>}
              <p className="text-meta">Limio ghi nhận trình duyệt dùng để điểm danh.</p>
            </div>
            <BottomBar>
              <button type="button" className="btn-primary w-full justify-center py-3" disabled={busy} onClick={start}>
                Bắt đầu
              </button>
            </BottomBar>
          </>
        )}
        {view.state === "done" &&
          (view.result === "present" || view.result === "late" ? (
            <p className="banner-success text-lg font-semibold">{DONE_TEXT[view.result]}</p>
          ) : (
            <p className="banner-warning text-lg font-semibold">
              {view.result === "failed" ? `Chưa đạt: đúng ${view.correctCount}/${view.total} câu, báo giảng viên` : DONE_TEXT[view.result]}
            </p>
          ))}
        {view.state === "already_present" && <p className="banner-success">Bạn đã được ghi có mặt.</p>}
        {view.state === "not_in_section" && <p className="banner-warning">Bạn không thuộc lớp {view.sectionName}. Báo giảng viên.</p>}
        {view.state === "need_scan" && <p className="banner-info">Đã quá hạn vào. Quét lại mã đang chiếu.</p>}
        {view.state === "closed" && <p className="banner-info">Phiên điểm danh đã đóng. Báo giảng viên.</p>}
      </div>
    );
  }

  const proofLeft = view.rescanProofMs - elapsed;
  const needScan = view.requireRescan && proofLeft <= 0;
  return (
    <div className="mt-4 space-y-4 pb-32">
      <p className="sticky top-0 z-10 -mx-4 border-b border-slate-200 bg-white/95 px-4 py-2 text-right text-2xl font-bold tabular-nums dark:border-slate-800 dark:bg-slate-950/95" aria-label="Thời gian còn lại">
        {qrClock(remaining)}
      </p>
      {banner}
      {unsaved && <p className="banner-warning">Chưa lưu được, đang thử lại. Giữ trang này mở.</p>}
      {view.questions.map((q, i) => (
        <section key={q.id} className="card p-4" onBlur={() => TYPED.has(q.type) && pending.current.has(q.id) && void flush()}>
          <h2 className="text-meta mb-2">
            Câu {i + 1}/{view.questions.length}
          </h2>
          <ExamQuestion question={q} value={answers[q.id] ?? null} onChange={(v) => answer(q.id, q.type, v)} optionOrder={q.optionOrder} compact />
        </section>
      ))}
      <BottomBar>
        {view.requireRescan && !needScan && <p className="mb-2 text-center text-sm">Đã quét. Bấm Nộp trong {Math.ceil(proofLeft / 1000)} giây.</p>}
        <button
          type="button"
          className="btn-primary w-full justify-center py-3"
          disabled={busy || expired}
          onClick={needScan ? () => setScanning(true) : submit}
        >
          {needScan ? "Quét mã để nộp" : "Nộp"}
        </button>
      </BottomBar>
      {scanning && (
        <InPageScanner
          sessionId={sessionId}
          onClose={() => setScanning(false)}
          onFailed={(text) => {
            setScanning(false);
            setNotice(text);
            void load();
          }}
          onScanned={() => {
            setScanning(false);
            void submit();
          }}
        />
      )}
    </div>
  );
}

/** Nút chính nằm đáy màn hình để bấm được bằng một tay. */
function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto max-w-xl">{children}</div>
    </div>
  );
}
