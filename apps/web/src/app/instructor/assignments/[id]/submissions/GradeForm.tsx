"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/apiUrl";
import { toast } from "@/lib/toast";
import SuspectedInstructionNotice from "@/components/SuspectedInstructionNotice";
import { AI_GRADE_CHAR_BUDGET_TEXT, AI_GRADE_PAGE_LIMIT, estimatePages } from "@feedbackme/shared-types";

type Unread = { what: string; why: string };

function describeAiGradeError(status: number, code: string | undefined): string {
  if (code === "unauthorized") return "Phiên đăng nhập đã hết hạn — tải lại trang.";
  if (code === "forbidden") return "Bạn không có quyền chấm bài này.";
  if (code === "submission_not_found") return "Không tìm thấy bài nộp (có thể đã bị xoá).";
  if (code === "empty_submission") return "Bài nộp đang trống — không có gì để AI đọc.";
  if (code === "attachment_unreadable") return "AI không đọc được bài này.";
  if (code === "openai_not_configured") return "Chưa cấu hình AI cho hệ thống — báo admin.";
  if (code === "global_token_cap" || code === "daily_token_cap")
    return "Hệ thống đang vượt hạn mức dùng AI hôm nay — thử lại sau.";
  if (code === "no_token_budget") return "Ví token AI của bạn đã hết cho tháng này.";
  if (code === "openai_error" || code === "json_parse_failed")
    return "AI xử lý thất bại — thử lại.";
  return "Gợi ý điểm thất bại. Thử lại sau.";
}

/** Gợi ý AI đã lưu từ lần chấm hàng loạt (chưa phải điểm chốt). */
export type SavedAiSuggestion = {
  score: number;
  feedback: string;
  rationale: string;
  criteria: { name: string; maxPoints: number; points: number }[] | null;
  hadRubric: boolean;
  unread: Unread | null;
  truncated: { sentChars: number; totalChars: number } | null;
  /** `stale` = học viên đã nộp lại sau khi AI đọc — không điền sẵn. */
  state: "fresh" | "stale";
  /** Câu trong bài nghi là lời nhắn cho người chấm — không điền sẵn, không chốt hàng loạt. */
  suspectedInstruction?: string | null;
};

export default function GradeForm({
  submissionId,
  maxScore,
  initialScore,
  initialFeedback,
  isGraded,
  attachmentUrl = null,
  aiSuggestion = null,
  onDirtyChange,
  onSavedNext,
}: {
  submissionId: string;
  maxScore: number;
  initialScore: number | null;
  initialFeedback: string | null;
  isGraded: boolean;
  /** Có tệp/link đính kèm → nói trước cho GV biết AI đọc được tới đâu. */
  attachmentUrl?: string | null;
  /** Gợi ý AI đã lưu sẵn (chấm hàng loạt). Bài chưa chấm + gợi ý còn mới thì điền sẵn vào ô điểm/nhận xét. */
  aiSuggestion?: SavedAiSuggestion | null;
  /** Báo khi điểm/nhận xét đang khác bản đã lưu — để modal hỏi trước khi chuyển bài. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Có bài kế tiếp → hiện nút "Chấm & bài tiếp"; gọi sau khi lưu thành công. */
  onSavedNext?: (() => void) | null;
}) {
  const router = useRouter();
  // Điền sẵn từ gợi ý AI chỉ khi bài CHƯA chấm và gợi ý còn mới. Mốc "chưa lưu" tính theo phần điền sẵn: điền sẵn rồi
  // để nguyên thì chuyển bài không bị hỏi "chưa lưu" (vẫn chưa ghi gì vào DB — chỉ "Chấm điểm" mới ghi).
  const seed = !isGraded && aiSuggestion?.state === "fresh" && !aiSuggestion.suspectedInstruction ? aiSuggestion : null;
  const baseScore = initialScore ?? seed?.score ?? null;
  const baseFeedback = initialFeedback ?? seed?.feedback ?? "";
  const [score, setScore] = useState(baseScore !== null ? String(baseScore) : "");
  const [feedback, setFeedback] = useState(baseFeedback);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const scoreDirty =
      score.trim() === ""
        ? baseScore !== null
        : Number(score) !== baseScore;
    const feedbackDirty = feedback.trim() !== baseFeedback.trim();
    onDirtyChange?.(scoreDirty || feedbackDirty);
  }, [score, feedback, baseScore, baseFeedback, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiUnread, setAiUnread] = useState<Unread | null>(null);
  const [aiSuspected, setAiSuspected] = useState<string | null>(null);
  const [aiTruncated, setAiTruncated] = useState<{ sentChars: number; totalChars: number } | null>(null);

  async function suggestWithAi() {
    setAiBusy(true);
    setAiError(null);
    setAiNote(null);
    setAiUnread(null);
    setAiTruncated(null);
    setAiSuspected(null);
    try {
      const res = await fetch(apiUrl(`/api/submissions/${submissionId}/suggest-grade`), {
        method: "POST",
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = d as { error?: string; details?: Unread };
        setAiError(describeAiGradeError(res.status, err.error));
        if (err.error === "attachment_unreadable" && err.details) setAiUnread(err.details);
        return;
      }
      const suggestion = d as {
        score: number;
        feedback: string;
        rationale: string;
        hadRubric: boolean;
        criteria?: { name: string; maxPoints: number; points: number }[];
        read?: string[];
        unread?: Unread | null;
        truncated?: { sentChars: number; totalChars: number };
        suspectedInstruction?: string | null;
      };
      setScore(String(suggestion.score));
      setFeedback(suggestion.feedback);
      setScoreError(null);
      setAiUnread(suggestion.unread ?? null);
      setAiTruncated(suggestion.truncated ?? null);
      setAiSuspected(suggestion.suspectedInstruction ?? null);
      setAiNote(
        (suggestion.read?.length ? `AI đã đọc: ${suggestion.read.join(", ")}. ` : "") +
        (suggestion.hadRubric ? "" : "⚠ Chưa có rubric — hãy nhập ở ô Rubric chấm điểm phía trên để AI chấm sát hơn. ") +
          `AI: ${suggestion.rationale}` +
          (suggestion.criteria?.length
            ? ` — Theo tiêu chí: ${suggestion.criteria
                .map((c) => `${c.name} ${c.points}/${c.maxPoints}`)
                .join("; ")}.`
            : ""),
      );
    } catch {
      setAiError("Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      setAiBusy(false);
    }
  }

  function validateScore(value: string): string | null {
    if (value.trim() === "") return "Hãy nhập điểm";
    const n = Number(value);
    if (Number.isNaN(n)) return "Điểm phải là số";
    if (n < 0) return "Điểm không thể âm";
    if (n > maxScore) return `Điểm tối đa là ${maxScore}`;
    return null;
  }

  /** Lưu điểm + nhận xét. Trả true khi server đã lưu. */
  async function save(): Promise<boolean> {
    const err = validateScore(score);
    if (err) {
      setScoreError(err);
      return false;
    }
    setBusy(true);
    setServerError(null);
    const res = await fetch(apiUrl(`/api/submissions/${submissionId}/grade`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        score: Number(score),
        feedback: feedback.trim() || null,
      }),
    });
    setBusy(false);
    if (res.ok) {
      toast.success(isGraded ? "Đã cập nhật điểm" : "Đã chấm xong");
      router.refresh();
      return true;
    }
    const d = await res.json().catch(() => ({}));
    const msg = d.error ?? "Không lưu được điểm";
    setServerError(msg);
    toast.error(msg);
    return false;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    await save();
  }

  // Lưu xong mới chuyển; lưu lỗi thì ở lại để GV thấy lỗi và không mất nội dung.
  async function saveAndNext() {
    if (!onSavedNext || !(await save())) return;
    onDirtyChange?.(false); // đã lưu: chuyển bài không cần hỏi "chưa lưu"
    onSavedNext();
  }

  const scoreInputId = `grade-score-${submissionId}`;
  const scoreHelpId = `grade-score-help-${submissionId}`;

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      {aiSuggestion?.suspectedInstruction && !isGraded && (
        <SuspectedInstructionNotice quote={aiSuggestion.suspectedInstruction} />
      )}
      {aiSuggestion && !isGraded && (
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900">
          <p className="font-medium">
            ✨ Gợi ý của AI (chưa chốt): {aiSuggestion.score}/{maxScore}
            {aiSuggestion.state === "stale" && " — bài đã được nộp lại sau khi AI đọc, không điền sẵn"}
          </p>
          {seed && (
            <p className="mt-1">Điểm và nhận xét bên dưới được điền sẵn từ gợi ý này. Bạn xem lại và bấm &ldquo;Chấm điểm&rdquo; thì mới lưu.</p>
          )}
          <p className="mt-1">AI: {aiSuggestion.rationale}</p>
          {aiSuggestion.criteria && aiSuggestion.criteria.length > 0 && (
            <p className="mt-1">
              Theo tiêu chí: {aiSuggestion.criteria.map((c) => `${c.name} ${c.points}/${c.maxPoints}`).join("; ")}.
            </p>
          )}
          {!aiSuggestion.hadRubric && <p className="mt-1">⚠ Chưa có rubric nên AI chấm kém căn cứ hơn.</p>}
          {aiSuggestion.unread && (
            <p className="mt-1">
              ⚠ AI chưa đọc {aiSuggestion.unread.what} học viên nộp kèm. {aiSuggestion.unread.why}
            </p>
          )}
          {aiSuggestion.truncated && (
            <p className="mt-1">
              ⚠ Bài dài khoảng {estimatePages(aiSuggestion.truncated.totalChars)} trang — AI chỉ chấm phần đầu.
            </p>
          )}
          {aiSuggestion.state === "stale" && (
            <button
              type="button"
              className="mt-2 rounded border border-violet-300 bg-white px-2 py-1 text-xs font-medium hover:bg-violet-100"
              onClick={() => {
                setScore(String(aiSuggestion.score));
                setFeedback(aiSuggestion.feedback);
                setScoreError(null);
              }}
            >
              Vẫn dùng gợi ý cũ
            </button>
          )}
        </div>
      )}
      <div>
        <button
          type="button"
          onClick={suggestWithAi}
          disabled={aiBusy || busy}
          className="rounded border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-800 hover:bg-violet-100 disabled:opacity-50"
        >
          {aiBusy ? "Đang gợi ý…" : "✨ Gợi ý điểm bằng AI"}
        </button>
        <p className="mt-1.5 text-[11px] text-faint">
          AI đọc đề bài, rubric (nếu có) và bài nộp rồi điền tạm điểm + nhận xét —
          bạn xem lại trước khi bấm &ldquo;Chấm điểm&rdquo;, AI không tự lưu gì cả.
          {attachmentUrl && (
            <>
              {" "}
              Tệp đính kèm: AI đọc được chữ trong PDF/Word, Google Docs/Trang tính/Trang trình bày đã mở quyền
              xem, và nghe bài nói (chưa có bản chữ thì chuyển ngay, tính vào ví AI của bạn). AI không chấm ảnh
              và video — phần đó bạn tự xem.
            </>
          )}{" "}
          AI sẽ chấm tối đa được {AI_GRADE_CHAR_BUDGET_TEXT} ký tự (khoảng {AI_GRADE_PAGE_LIMIT} trang) mỗi bài;
          muốn AI chấm đủ, hãy yêu cầu sinh viên nộp không quá {AI_GRADE_PAGE_LIMIT} trang.
        </p>
        {aiError && (
          <p role="alert" className="banner-danger mt-1.5 text-sm">
            {aiError}
          </p>
        )}
        {aiSuspected && !aiSuggestion?.suspectedInstruction && (
          <div className="mt-1.5">
            <SuspectedInstructionNotice quote={aiSuspected} />
          </div>
        )}
        {aiTruncated && (
          <p role="status" className="banner-warning mt-1.5 text-xs">
            ⚠ Bài dài khoảng {estimatePages(aiTruncated.totalChars)} trang — AI sẽ chấm tối đa được{" "}
            {AI_GRADE_CHAR_BUDGET_TEXT} ký tự (khoảng {AI_GRADE_PAGE_LIMIT} trang) nên điểm gợi ý chưa tính phần
            sau. Muốn AI chấm đủ, hãy yêu cầu sinh viên nộp không quá {AI_GRADE_PAGE_LIMIT} trang.
          </p>
        )}
        {aiUnread && (
          <p role="status" className="banner-warning mt-1.5 text-xs">
            ⚠ AI chưa đọc {aiUnread.what} học viên nộp kèm. {aiUnread.why}
          </p>
        )}
        {aiNote && <p className="mt-1.5 text-xs text-muted">{aiNote}</p>}
      </div>
      <div>
        <div className="flex items-center gap-3">
          <label className="label" htmlFor={scoreInputId}>
            Điểm
          </label>
          <input
            id={scoreInputId}
            type="number"
            min={0}
            max={maxScore}
            step="0.1"
            value={score}
            onChange={(e) => {
              setScore(e.target.value);
              if (scoreError) setScoreError(validateScore(e.target.value));
            }}
            onBlur={() => setScoreError(validateScore(score))}
            required
            aria-invalid={!!scoreError}
            aria-describedby={scoreHelpId}
            className={`input w-24 ${
              scoreError ? "border-danger-500 focus:border-danger-500" : ""
            }`}
          />
          <span className="text-xs text-faint">
            / <span className="font-semibold">{maxScore}</span>
          </span>
        </div>
        <p
          id={scoreHelpId}
          className={`help ${scoreError ? "text-danger-600" : ""}`}
        >
          {scoreError ?? `Nhập số từ 0 đến ${maxScore}.`}
        </p>
      </div>
      <div>
        <label className="label" htmlFor={`grade-fb-${submissionId}`}>
          Nhận xét
        </label>
        <textarea
          id={`grade-fb-${submissionId}`}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          rows={3}
          placeholder="Nhận xét cho học viên (optional)..."
          className="textarea mt-1.5"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={busy || !!scoreError}
          className="btn-primary btn-sm"
        >
          {busy ? "Đang lưu..." : isGraded ? "Cập nhật điểm" : "✓ Chấm điểm"}
        </button>
        {onSavedNext && (
          <button
            type="button"
            onClick={saveAndNext}
            disabled={busy || !!scoreError}
            className="btn-secondary btn-sm"
          >
            {isGraded ? "Cập nhật & bài tiếp →" : "Chấm & bài tiếp →"}
          </button>
        )}
        {serverError && (
          <span className="text-xs text-danger-600" role="alert">
            {serverError}
          </span>
        )}
      </div>
    </form>
  );
}
