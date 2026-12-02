"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiUrl } from "@/lib/apiUrl";

export type RubricQuestion = {
  id: string;
  /** "Câu 1", "Câu 2"… theo thứ tự trong đề. */
  label: string;
  promptExcerpt: string;
  points: number;
  rubric: string;
};

const MAX = 5000;

/**
 * Nhập/sửa rubric (văn bản tự do) của từng câu tự luận ngay ở trang chấm (docs/tieu-chi/cham-tu-luan-bang-ai-hang-loat.md,
 * AC1). Lưu vào `config.rubric` của câu — cùng nơi trình soạn câu hỏi đọc/ghi. Sửa được cả khi đã có bài nộp: rubric
 * chỉ ảnh hưởng cách chấm sau này, không đổi điểm đã chốt.
 */
export default function EssayRubricPanel({ questions }: { questions: RubricQuestion[] }) {
  const router = useRouter();
  const missing = questions.filter((q) => !q.rubric.trim()).length;
  const [open, setOpen] = useState(missing > 0);
  const [drafts, setDrafts] = useState<Record<string, string>>(() => Object.fromEntries(questions.map((q) => [q.id, q.rubric])));
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(q: RubricQuestion) {
    setSaving(q.id);
    setError(null);
    setSaved(null);
    try {
      const res = await fetch(apiUrl(`/api/exam-questions/${q.id}/rubric`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rubric: drafts[q.id] ?? "" }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          d.error === "forbidden"
            ? "Bạn không có quyền sửa đề này."
            : d.error === "exam_not_draft"
              ? "Đề đã lưu trữ nên không sửa rubric được."
              : d.error === "validation_failed"
                ? `Rubric tối đa ${MAX.toLocaleString("vi-VN")} ký tự.`
                : "Không lưu được rubric. Thử lại sau.",
        );
        return;
      }
      setSaved(q.id);
      router.refresh();
    } catch {
      setError("Mất kết nối tới máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-default bg-white p-4" aria-label="Rubric chấm tự luận">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Rubric chấm tự luận</h2>
          <p className="text-xs text-faint">
            {missing > 0
              ? `${missing}/${questions.length} câu chưa có rubric — AI sẽ chấm theo đề bài.`
              : "Mọi câu tự luận đã có rubric."}{" "}
            Sửa rubric không đổi điểm đã chốt; đề xuất AI đã có sẽ được đánh dấu &ldquo;chấm theo rubric cũ&rdquo;.
          </p>
        </div>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Thu gọn" : "Nhập / sửa rubric"}
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-4">
          {questions.map((q) => {
            const draft = drafts[q.id] ?? "";
            const dirty = draft.trim() !== q.rubric.trim();
            return (
              <div key={q.id} className="rounded-xl border border-default p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">
                    {q.label} <span className="font-normal text-faint">· {q.points} điểm</span>
                  </p>
                  <span className={`text-xs ${q.rubric.trim() ? "text-emerald-700" : "text-amber-700"}`}>
                    {q.rubric.trim() ? "Đã có rubric" : "Chưa có rubric"}
                  </span>
                </div>
                {q.promptExcerpt && <p className="mt-1 text-xs text-faint">{q.promptExcerpt}</p>}
                <label className="sr-only" htmlFor={`rubric-${q.id}`}>
                  Rubric của {q.label}
                </label>
                <textarea
                  id={`rubric-${q.id}`}
                  rows={5}
                  maxLength={MAX}
                  value={draft}
                  onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                  className="mt-2 w-full rounded border border-default px-2 py-1 text-sm"
                  placeholder="Vd: Đủ 3 ý chính (…); mỗi ý có ví dụ minh hoạ; bố cục rõ ràng. Trừ điểm nếu lạc đề."
                />
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-faint">
                    {draft.length.toLocaleString("vi-VN")}/{MAX.toLocaleString("vi-VN")} ký tự
                  </span>
                  <div className="flex items-center gap-2">
                    {saved === q.id && !dirty && (
                      <span role="status" className="text-xs text-emerald-700">
                        Đã lưu
                      </span>
                    )}
                    <button type="button" className="btn-primary btn-sm" disabled={!dirty || saving !== null} onClick={() => save(q)}>
                      {saving === q.id ? "Đang lưu…" : "Lưu rubric"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {error && (
            <p role="alert" className="banner-danger text-sm">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
