"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot } from "lucide-react";
import { apiUrl } from "@/lib/apiUrl";
import { aiSuggestErrorText } from "@/lib/aiErrorText";

interface Breakdown {
  topic: string;
  note: string;
}

interface Props {
  examId: string;
  attemptId: string;
  aiSuggestedScore: number | null;
  aiSummary: string | null;
  aiRubricBreakdown: Breakdown[] | null;
  instructorScore: number | null;
  instructorNotes: string;
  /** true khi GV đã chốt điểm (status approved/overridden) — chấm lại thay vì chấm mới. */
  graded: boolean;
  /**
   * true = để trống ô điểm, giảng viên tự nhập hoặc bấm "Dùng điểm AI", và ghi lại cách ra điểm
   * (docs/du-lieu-nghien-cuu.md). Ô điền sẵn điểm AI khiến không biết giảng viên có tự chấm hay không.
   */
  measure: boolean;
}

const GENERATE_ERROR: Record<string, string> = {
  openai_not_configured: "Chưa cấu hình OpenAI. Vào Admin → Tích hợp để thêm khoá.",
  attempt_not_ended: "Lượt thi chưa kết thúc.",
};

export default function OralGradeForm({
  examId,
  attemptId,
  aiSuggestedScore,
  aiSummary,
  aiRubricBreakdown,
  instructorScore,
  instructorNotes,
  graded,
  measure,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(!graded);
  const [score, setScore] = useState(String(instructorScore ?? (measure ? "" : (aiSuggestedScore ?? 0))));
  const [notes, setNotes] = useState(instructorNotes);
  const [suggestedScore, setSuggestedScore] = useState(aiSuggestedScore);
  const [summary, setSummary] = useState(aiSummary);
  const [breakdown, setBreakdown] = useState(aiRubricBreakdown);
  const [suggesting, setSuggesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shownAt = useRef<string | null>(null);
  const aiUsed = useRef<{ score: number; at: string } | null>(null);

  useEffect(() => {
    if (!measure || !open || suggestedScore === null) return;
    shownAt.current = new Date().toISOString();
    // Chỉ để đo: hỏng thì bỏ qua, không làm phiền người đang chấm.
    fetch(apiUrl(`/api/exams/${examId}/oral-attempt/${attemptId}/evaluation/viewed`), { method: "POST" }).catch(() => {});
  }, [measure, open, suggestedScore, examId, attemptId]);

  function applyAiScore() {
    if (suggestedScore === null) return;
    aiUsed.current = { score: suggestedScore, at: new Date().toISOString() };
    setScore(String(suggestedScore));
  }

  function decision() {
    const used = aiUsed.current;
    return {
      source: !used ? "typed" : used.score === Number(score) ? "used_ai" : "edited_ai",
      aiScoreShownAt: shownAt.current,
      aiScoreUsedAt: used?.at ?? null,
    };
  }

  async function suggest() {
    setSuggesting(true);
    setError(null);
    const res = await fetch(
      apiUrl(`/api/exams/${examId}/oral-attempt/${attemptId}/evaluation/generate`),
      { method: "POST" },
    );
    const data = await res.json().catch(() => ({}));
    setSuggesting(false);
    if (!res.ok) {
      const code = typeof data?.error === "string" ? data.error : "llm_failed";
      setError(GENERATE_ERROR[code] ?? aiSuggestErrorText(code) ?? `Gợi ý lỗi: ${code}`);
      return;
    }
    if (typeof data.aiSuggestedScore === "number") {
      setSuggestedScore(data.aiSuggestedScore);
      if (!measure) setScore(String(data.aiSuggestedScore));
    }
    if (typeof data.aiSummary === "string") {
      setSummary(data.aiSummary);
      if (!notes) setNotes(data.aiSummary);
    }
    router.refresh();
  }

  if (!open) {
    return (
      <div className="rounded border border-default bg-white p-4">
        <p className="text-sm">
          Điểm đã chốt: <span className="font-semibold">{instructorScore} / 100</span>
        </p>
        {instructorNotes && <p className="mt-1 text-sm text-faint">{instructorNotes}</p>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-3 rounded border border-default px-3 py-1.5 text-xs font-medium hover:bg-slate-50"
        >
          Sửa điểm
        </button>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(score);
    if (score.trim() === "" || !(value >= 0 && value <= 100)) {
      setError("Điểm phải trong khoảng 0 — 100.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(apiUrl(`/api/exams/${examId}/oral-attempt/${attemptId}/evaluation`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ score: value, notes: notes || undefined, ...(measure && { decision: decision() }) }),
    });
    setSaving(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(typeof d?.error === "string" ? d.error : "save_failed");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <div className="rounded border border-default bg-white p-4">
        <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600">
          <Bot className="h-3.5 w-3.5" />
          AI đề xuất
        </p>
        {suggestedScore !== null && (
          <p className="mb-2 inline-flex w-fit items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-900/30 dark:text-violet-300">
            Đã lưu điểm AI tạm — học viên chưa xem được
          </p>
        )}
        {suggestedScore !== null && (
          <p className="mb-1.5 text-sm font-semibold">
            {suggestedScore} / 100 — kiểm tra trước khi chốt:
          </p>
        )}
        {summary && (
          <p className="whitespace-pre-wrap text-sm text-faint">{summary}</p>
        )}
        {breakdown && breakdown.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-faint">
            {breakdown.map((b, i) => (
              <li key={i}>
                <strong className="text-[rgb(var(--text))]">{b.topic}:</strong> {b.note}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          <button
            type="button"
            onClick={suggest}
            disabled={suggesting}
            className="inline-flex items-center gap-1.5 rounded border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-800 hover:bg-violet-100 disabled:opacity-50"
          >
            <Bot className="h-3.5 w-3.5" />
            {suggesting ? "Đang phân tích…" : graded ? "Chấm lại bằng AI" : "Chấm bằng AI"}
          </button>
          <p className="mt-1.5 text-xs text-faint">
            Chỉ sinh đề xuất mới, không tự đổi điểm đã chốt — bạn tự quyết có
            cập nhật lại theo đề xuất mới hay không.
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="rounded border border-default bg-white p-4">
        <label className="block">
          <span className="block text-sm font-semibold">Điểm của bạn</span>
          <span className="mt-1 flex items-baseline gap-2">
            <input
              type="number"
              min={0}
              max={100}
              step="any"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              className="w-20 rounded border border-default px-2 py-1.5 text-center text-lg font-bold"
              required
            />
            <span className="text-sm text-faint">/ 100</span>
          </span>
        </label>
        {measure && suggestedScore !== null && (
          <button
            type="button"
            onClick={applyAiScore}
            className="mt-2 inline-flex items-center gap-1.5 rounded border border-violet-300 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-800 hover:bg-violet-100"
          >
            <Bot className="h-3.5 w-3.5" />
            Dùng điểm AI ({suggestedScore})
          </button>
        )}
        <label className="mt-4 block">
          <span className="block text-sm font-semibold">Ghi chú cho sinh viên (tuỳ chọn)</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded border border-default px-2 py-1.5 text-sm"
            placeholder="Vd: Trả lời tốt câu 1-2, câu 3 chưa nắm rõ khái niệm…"
          />
        </label>
        {error && (
          <div className="mt-3 rounded border border-red-300 bg-red-50 p-2 text-xs text-red-800">
            {error}
          </div>
        )}
        <div className="mt-3 flex justify-end gap-2">
          {graded && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded border border-default px-3 py-1.5 text-sm"
            >
              Huỷ
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-brand-600 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? "Đang lưu…" : graded ? "Lưu điểm mới" : "Chốt điểm"}
          </button>
        </div>
      </form>
    </>
  );
}
