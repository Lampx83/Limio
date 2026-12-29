"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/apiUrl";
import { clearEssaySelection, setEssaySelection, useEssaySelection } from "./essayApplySelection";

type Mode = "new" | "stale" | "all";

type Batch = {
  id: string;
  status: "running" | "completed" | "stopped" | "halted";
  total: number;
  done: number;
  failed: number;
  skipped: number;
  tokensUsed: number;
  stopRequested: boolean;
  haltReason: string | null;
  problems: { answerId: string; code: string }[];
};

type Plan = {
  pending: number;
  estimatedTokens: number;
  budgetTokens: number;
  runnable: number;
  overflow: number;
  excluded: Record<string, number>;
  missingRubricQuestions: number;
  summary: { gradable: number; withoutSuggestion: number; fresh: number; stale: number; empty: number; graded: number };
};

const HALT_TEXT: Record<string, string> = {
  no_token_budget:
    "Ví token AI đã hết nên lô dừng giữa chừng. Các đề xuất đã có vẫn được giữ; nạp thêm token rồi chạy tiếp, bài đã có đề xuất sẽ không chạy lại.",
  global_token_cap: "Hệ thống đang vượt hạn mức dùng AI hôm nay nên lô dừng. Chạy tiếp sau; đề xuất đã có vẫn được giữ.",
  daily_token_cap: "Hệ thống đang vượt hạn mức dùng AI hôm nay nên lô dừng. Chạy tiếp sau; đề xuất đã có vẫn được giữ.",
  rate_limited: "AI đang bị giới hạn lượt gọi nên lô dừng. Chạy tiếp sau; đề xuất đã có vẫn được giữ.",
  openai_not_configured: "Hệ thống chưa cấu hình AI — báo quản trị viên.",
  forbidden: "Bạn không còn quyền sửa đề này nên lô dừng.",
  timeout: "Lô đã chạy quá lâu mà không có tiến triển nên được đóng lại. Bấm chạy lại cho các bài còn thiếu.",
  internal_error: "Lô dừng vì lỗi hệ thống. Bấm chạy lại cho các bài còn thiếu.",
};

const PROBLEM_TEXT: Record<string, string> = {
  score_unreadable: "AI trả điểm không đọc được",
  already_graded: "đã được chốt tay trong lúc chạy",
  empty_answer: "học viên không trả lời",
  answer_not_found: "bài làm không còn",
  not_manual_gradable: "không phải câu chấm tay",
  ai_error: "AI xử lý thất bại",
  openai_error: "AI xử lý thất bại",
};

const EXCLUDED_TEXT: Record<string, string> = {
  has_suggestion: "đã có đề xuất",
  already_graded: "đã chốt điểm (không chạy lại; muốn chấm lại thì mở bài đó, bấm \"Sửa điểm\" rồi \"Gợi ý chấm\")",
  empty_answer: "học viên không trả lời (không gọi AI, không tốn token)",
  fresh_suggestion: "đã có đề xuất theo rubric hiện tại",
  no_suggestion: "chưa có đề xuất",
};

const APPLY_SKIP_TEXT: Record<string, string> = {
  no_suggestion: "chưa có đề xuất",
  already_graded: "đã được chốt",
  stale_rubric: "đề xuất chấm theo rubric cũ",
  suspected_instruction: "có câu nhắn người chấm, cần chấm riêng",
  failed: "không chốt được",
};

const fmt = (n: number) => n.toLocaleString("vi-VN");

/**
 * Chấm câu tự luận trong đề thi bằng AI hàng loạt (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md). Chỉ tạo ĐỀ XUẤT;
 * điểm chỉ được ghi khi giảng viên chốt (từng bài bằng "Chấm điểm", hoặc tích nhiều bài rồi "Chốt theo đề xuất AI").
 * Khung này không bao giờ ẩn khi còn bài đã có đề xuất, để sửa rubric xong vẫn có lối chấm lại.
 */
export default function EssayAiBatchPanel({
  examId,
  questions,
  readyAnswerIds,
}: {
  examId: string;
  questions: { id: string; label: string }[];
  /** Bài đang hiện trên trang đã có đề xuất theo rubric hiện tại (chốt được). */
  readyAnswerIds: string[];
}) {
  const router = useRouter();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [mode, setMode] = useState<Mode>("new");
  const [questionId, setQuestionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applyResult, setApplyResult] = useState<string | null>(null);
  const prevStatus = useRef<string | null>(null);
  const selectedAll = useEssaySelection();
  const ready = new Set(readyAnswerIds);
  const selected = Array.from(selectedAll).filter((id) => ready.has(id));

  const load = useCallback(
    async (m: Mode, q: string) => {
      try {
        const qs = new URLSearchParams({ mode: m });
        if (q) qs.set("questionId", q);
        const res = await fetch(apiUrl(`/api/exams/${examId}/essay-ai-grade?${qs}`));
        if (!res.ok) return;
        const d = (await res.json()) as { batch: Batch | null; plan: Plan };
        setBatch(d.batch);
        setPlan(d.plan);
      } catch {
        /* mạng chập chờn — lần thăm dò sau sẽ thử lại */
      } finally {
        setLoaded(true);
      }
    },
    [examId],
  );

  useEffect(() => {
    void load(mode, questionId);
  }, [load, mode, questionId]);

  // Thăm dò tiến độ khi lô đang chạy; chạy xong thì làm mới trang để thẻ bài hiện đề xuất mới.
  const running = batch?.status === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void load(mode, questionId), 3000);
    return () => clearInterval(t);
  }, [running, load, mode, questionId]);
  useEffect(() => {
    if (prevStatus.current === "running" && batch && batch.status !== "running") router.refresh();
    prevStatus.current = batch?.status ?? null;
  }, [batch, router]);

  function openConfirm(m: Mode) {
    setMode(m);
    setQuestionId("");
    setError(null);
    setConfirming(true);
  }
  function closeConfirm() {
    setConfirming(false);
    setMode("new");
    setQuestionId("");
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/exams/${examId}/essay-ai-grade`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, questionId: questionId || undefined }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          d.error === "no_token_budget"
            ? "Ví token AI của bạn không đủ cho bài nào. Nạp thêm token rồi thử lại."
            : d.error === "batch_running"
              ? "Đang có một lô chạy cho đề này."
              : d.error === "nothing_to_grade"
                ? "Không còn bài nào cần AI gợi ý."
                : d.error === "forbidden"
                  ? "Bạn không có quyền sửa đề này."
                  : d.error === "openai_not_configured"
                    ? "Hệ thống chưa cấu hình AI — báo quản trị viên."
                    : "Không bắt đầu được. Thử lại sau.",
        );
        await load(mode, questionId);
        return;
      }
      closeConfirm();
      await load("new", "");
    } catch {
      setError("Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      await fetch(apiUrl(`/api/exams/${examId}/essay-ai-grade/stop`), { method: "POST" });
      await load(mode, questionId);
    } finally {
      setBusy(false);
    }
  }

  async function applySelected() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/exams/${examId}/essay-ai-grade/apply`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerIds: selected }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        applied?: string[];
        skipped?: { answerId: string; reason: string }[];
      };
      if (!res.ok) {
        setError(d.error === "forbidden" ? "Bạn không có quyền chấm đề này." : "Không chốt được. Thử lại sau.");
        return;
      }
      const skipped = d.skipped ?? [];
      const why = Object.entries(
        skipped.reduce<Record<string, number>>((m, s) => ({ ...m, [s.reason]: (m[s.reason] ?? 0) + 1 }), {}),
      )
        .map(([r, n]) => `${n} bài ${APPLY_SKIP_TEXT[r] ?? r}`)
        .join("; ");
      setApplyResult(`Đã chốt ${d.applied?.length ?? 0} bài theo đề xuất AI${why ? `. Bỏ qua: ${why}` : ""}.`);
      setConfirmApply(false);
      clearEssaySelection();
      router.refresh();
    } catch {
      setError("Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return null;
  const s = plan?.summary;
  const finished = batch && batch.status !== "running" ? batch : null;
  // Không có gì để chạy hay chốt, không có lô nào đang chạy hay vừa xong: ẩn hẳn. Còn bài đã có đề xuất thì KHÔNG ẩn.
  if (!running && !finished && !confirming && (s?.gradable ?? 0) === 0 && readyAnswerIds.length === 0 && !applyResult) return null;

  const processed = batch ? batch.done + batch.failed + batch.skipped : 0;
  const pct = batch && batch.total > 0 ? Math.round((processed / batch.total) * 100) : 0;
  const problemSummary = finished
    ? Object.entries(
        finished.problems.reduce<Record<string, number>>((m, p) => ({ ...m, [p.code]: (m[p.code] ?? 0) + 1 }), {}),
      )
    : [];
  const needNew = s?.withoutSuggestion ?? 0;
  const needStale = s?.stale ?? 0;
  const onlyFresh = needNew === 0 && needStale === 0 && (s?.fresh ?? 0) > 0;

  return (
    <section className="mt-6 rounded-2xl border border-violet-200 bg-violet-50/60 p-4" aria-label="Chấm tự luận bằng AI hàng loạt">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-semibold text-violet-900">✨ Gợi ý điểm tự luận bằng AI cho cả đề</h2>
        {!running && !confirming && needNew > 0 && (
          <button type="button" className="btn-primary btn-sm" onClick={() => openConfirm("new")}>
            Gợi ý điểm bằng AI cho {needNew} bài tự luận chưa chấm
          </button>
        )}
        {!running && !confirming && needStale > 0 && (
          <button type="button" className={needNew > 0 ? "btn-secondary btn-sm" : "btn-primary btn-sm"} onClick={() => openConfirm("stale")}>
            Chấm lại {needStale} bài (sau khi sửa rubric)
          </button>
        )}
        {!running && !confirming && onlyFresh && (
          <button type="button" className="btn-secondary btn-sm" onClick={() => openConfirm("all")}>
            Chấm lại {s!.fresh} bài đã có đề xuất
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-violet-900/80">
        AI chỉ đề xuất điểm và nhận xét; không có điểm nào được ghi cho tới khi thầy/cô chốt. Học viên không thấy đề xuất.
        {onlyFresh && " Mọi bài chờ chấm đã có đề xuất theo rubric hiện tại."}
      </p>

      {error && (
        <p role="alert" className="banner-danger mt-2 text-sm">
          {error}
        </p>
      )}

      {confirming && !running && plan && (
        <div className="mt-3 rounded-xl border border-violet-200 bg-white p-3 text-sm">
          <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
            Chạy cho
            <select
              value={questionId}
              onChange={(e) => setQuestionId(e.target.value)}
              className="rounded border border-default px-2 py-1 text-sm"
              aria-label="Chọn câu tự luận"
            >
              <option value="">Tất cả câu tự luận</option>
              {questions.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2">
            Sẽ chạy AI cho <b>{plan.pending}</b> bài. Ước lượng cần khoảng <b>{fmt(plan.estimatedTokens)}</b> token; ví của bạn còn{" "}
            <b>{fmt(plan.budgetTokens)}</b> token.
          </p>
          {plan.missingRubricQuestions > 0 && (
            <p className="banner-warning mt-2 text-xs">
              Chưa có rubric ở {plan.missingRubricQuestions} câu: AI sẽ chấm theo đề bài. Nhập rubric ở khối &ldquo;Rubric chấm tự luận&rdquo; phía trên
              để điểm sát ý thầy/cô hơn.
            </p>
          )}
          {plan.overflow > 0 && (
            <p className="banner-warning mt-2 text-xs">
              Ví chỉ đủ khoảng {plan.runnable}/{plan.pending} bài. Hệ thống sẽ chạy {plan.runnable} bài đầu (theo thứ tự nộp) rồi dừng; nạp thêm token để
              chạy phần còn lại.
            </p>
          )}
          {Object.keys(plan.excluded).length > 0 && (
            <p className="mt-2 text-xs text-muted">
              Bỏ qua:{" "}
              {Object.entries(plan.excluded)
                .filter(([k]) => EXCLUDED_TEXT[k])
                .map(([k, n]) => `${n} bài ${EXCLUDED_TEXT[k]}`)
                .join("; ") || "—"}
              .
            </p>
          )}
          {mode !== "stale" && (
            <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={mode === "all"} onChange={(e) => setMode(e.target.checked ? "all" : "new")} />
              Chạy lại cả bài đã có đề xuất (tốn thêm token)
            </label>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={busy || plan.runnable === 0} onClick={start}>
              {busy ? "Đang bắt đầu…" : `Bắt đầu (${plan.runnable} bài)`}
            </button>
            <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={closeConfirm}>
              Huỷ
            </button>
          </div>
        </div>
      )}

      {running && batch && (
        <div className="mt-3" role="status" aria-live="polite">
          <div className="flex items-center justify-between text-sm">
            <span>
              Đã xong {processed}/{batch.total} bài
              {batch.failed > 0 && <span className="text-danger-700"> · lỗi {batch.failed}</span>}
              {batch.skipped > 0 && <span className="text-muted"> · bỏ qua {batch.skipped}</span>}
            </span>
            <button type="button" className="btn-secondary btn-sm" disabled={busy || batch.stopRequested} onClick={stop}>
              {batch.stopRequested ? "Đang dừng…" : "Dừng"}
            </button>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-violet-100">
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">
            Có thể đóng trang, lô vẫn chạy nền. Bài đang chạy sẽ xong rồi mới dừng khi bấm &ldquo;Dừng&rdquo;.
          </p>
        </div>
      )}

      {finished && !running && (
        <div className="mt-3 text-sm" role="status">
          <p>
            {finished.status === "completed" ? "Lô gần nhất đã xong" : finished.status === "stopped" ? "Lô gần nhất đã dừng theo yêu cầu" : "Lô gần nhất dừng giữa chừng"}
            : {finished.done}/{finished.total} bài có đề xuất
            {finished.failed > 0 && `, ${finished.failed} bài lỗi`}
            {finished.skipped > 0 && `, ${finished.skipped} bài chưa gợi ý được`}
            {finished.tokensUsed > 0 && ` · đã dùng khoảng ${fmt(finished.tokensUsed)} token`}.
          </p>
          {finished.haltReason && <p className="banner-warning mt-2 text-xs">{HALT_TEXT[finished.haltReason] ?? "Lô dừng giữa chừng."}</p>}
          {problemSummary.length > 0 && (
            <p className="mt-1 text-xs text-muted">
              Chưa gợi ý được: {problemSummary.map(([code, n]) => `${n} bài (${PROBLEM_TEXT[code] ?? code})`).join("; ")}. Các bài lỗi sẽ được chạy lại khi
              bạn bấm chạy lần nữa.
            </p>
          )}
        </div>
      )}

      {readyAnswerIds.length > 0 && !running && (
        <div className="mt-3 border-t border-violet-200 pt-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              {readyAnswerIds.length} bài đang hiện đã có đề xuất, sẵn sàng chốt
              {selected.length > 0 && <b> · đã chọn {selected.length}</b>}.
            </span>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setEssaySelection(readyAnswerIds)}>
              Chọn tất cả {readyAnswerIds.length} bài
            </button>
            {selected.length > 0 && (
              <button type="button" className="btn-secondary btn-sm" onClick={() => clearEssaySelection()}>
                Bỏ chọn
              </button>
            )}
            <button type="button" className="btn-primary btn-sm" disabled={selected.length === 0 || busy} onClick={() => setConfirmApply(true)}>
              Chốt theo đề xuất AI cho {selected.length} bài
            </button>
          </div>
          {confirmApply && selected.length > 0 && (
            <div className="mt-2 rounded-xl border border-violet-200 bg-white p-3">
              <p>
                Sẽ <b>ghi điểm thật</b> cho {selected.length} bài đúng bằng điểm AI đề xuất, kèm <b>nhận xét của AI làm phản hồi mà học viên sẽ thấy</b> khi
                xem lại bài. Điểm lượt thi được tính lại; có thể sửa từng bài sau bằng &ldquo;Sửa điểm&rdquo;.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={applySelected}>
                  {busy ? "Đang chốt…" : `Chốt ${selected.length} bài`}
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmApply(false)}>
                  Huỷ
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {applyResult && (
        <p role="status" className="mt-2 text-sm">
          {applyResult}
        </p>
      )}
    </section>
  );
}
