"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PlacementSettings } from "@feedbackme/core-lms";
import { PLACEMENT_LEVELS, PLACEMENT_LEVEL_LABELS, type PlacementLevel } from "@feedbackme/shared-types";
import { apiUrl } from "@/lib/apiUrl";
import { formatScore } from "@/lib/formatScore";

const ERRORS: Record<string, string> = {
  not_increasing: "Mức trên phải có điểm cao hơn mức dưới.",
  above_total: "Có mức điểm cao hơn tổng điểm của đề.",
  exam_not_usable: "Đề này không còn dùng được. Tải lại trang rồi chọn đề khác.",
  validation_failed: "Kiểm tra lại các ô điểm: chỉ nhập số từ 0 trở lên.",
  forbidden: "Bạn không có quyền sửa khoá này.",
};
const UPPER = PLACEMENT_LEVELS.slice(1);

export default function PlacementForm({ courseId, settings: s }: { courseId: string; settings: PlacementSettings }) {
  const router = useRouter();
  const usable = s.exams.some((e) => e.id === s.current?.examId);
  const [examId, setExamId] = useState(usable ? s.current!.examId : s.exams.length === 1 ? s.exams[0]!.id : "");
  const [scores, setScores] = useState<Record<string, string>>(Object.fromEntries(UPPER.map((l) => [l, s.current?.minScores[l]?.toString() ?? ""])));
  const [levels, setLevels] = useState<Record<string, PlacementLevel | "">>(Object.fromEntries(s.modules.map((m) => [m.id, s.current?.moduleLevels[m.id] ?? ""])));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const exam = s.exams.find((e) => e.id === examId);
  const unused = PLACEMENT_LEVELS.filter((l) => (l === PLACEMENT_LEVELS[0] || scores[l]?.trim()) && !Object.values(levels).includes(l));

  async function send(method: "PUT" | "DELETE", body: unknown, done: string) {
    setBusy(true);
    setNote(null);
    const res = await fetch(apiUrl(`/api/courses/${courseId}/placement`), { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const j = res && !res.ok ? ((await res.json().catch(() => null)) as { error?: string } | null) : null;
    setNote(res?.ok ? { ok: true, text: done } : { ok: false, text: ERRORS[j?.error ?? ""] ?? "Chưa lưu được. Kiểm tra mạng rồi thử lại." });
    setBusy(false);
    if (res?.ok) router.refresh();
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const minScores: Record<string, number> = { [PLACEMENT_LEVELS[0]]: 0 };
    for (const l of UPPER) {
      const raw = scores[l]!.trim().replace(",", ".");
      if (!raw) continue;
      const v = Number(raw);
      if (!Number.isFinite(v) || v < 0) return setNote({ ok: false, text: ERRORS.validation_failed! });
      minScores[l] = v;
    }
    void send("PUT", { examId, minScores, moduleLevels: Object.fromEntries(Object.entries(levels).filter(([, l]) => l)) }, "Đã lưu. Sinh viên thấy bài kiểm tra ở đầu trang khoá.");
  }

  return (
    <form onSubmit={save} className="mt-6 space-y-6">
      {s.current && !usable && (
        <p className="banner-warning text-body">Đề đang dùng không còn xuất bản hoặc không còn là đề thi thử, nên sinh viên mới không thấy bài kiểm tra. Chọn đề khác hoặc xuất bản lại đề cũ.</p>
      )}
      <section className="card">
        <h2 className="text-h4"><label htmlFor="pl-exam">Đề kiểm tra</label></h2>
        <select id="pl-exam" className="input mt-3" value={examId} onChange={(e) => setExamId(e.target.value)} required>
          <option value="">Chọn đề</option>
          {s.exams.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        <p className="mt-2 text-sm text-muted">
          {exam ? `${exam.questions} câu, ${exam.minutes} phút, tổng ${formatScore(exam.totalPoints)} điểm.` : "Chỉ hiện đề thi thử đã xuất bản của khoá này."}
          {" "}Đề đã chọn không hiện ở khối Thi thử và sinh viên không luyện đề được, để không lộ đáp án.
        </p>
      </section>

      <section className="card">
        <h2 className="text-h4">Mức điểm</h2>
        <p className="mt-1 text-sm text-muted">Điểm tối thiểu để được xếp vào từng trình độ. Để trống nếu đề không kiểm tra tới trình độ đó.</p>
        <div className="mt-3 space-y-3">
          <p className="flex items-center gap-4 text-body"><span className="w-24">{PLACEMENT_LEVEL_LABELS[PLACEMENT_LEVELS[0]]}</span><span className="text-muted">Từ 0 điểm</span></p>
          {UPPER.map((l) => (
            <div key={l} className="flex items-center gap-4 text-body">
              <label htmlFor={`pl-${l}`} className="w-24">{PLACEMENT_LEVEL_LABELS[l]}</label>
              <span className="text-muted">Từ</span>
              <input id={`pl-${l}`} className="input w-24" inputMode="decimal" value={scores[l]} onChange={(e) => setScores({ ...scores, [l]: e.target.value })} />
              <span className="text-muted">điểm</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="text-h4">Chương học theo trình độ</h2>
        <p className="mt-1 text-sm text-muted">Sinh viên được gợi ý bài trong các chương cùng trình độ với kết quả của mình.</p>
        <div className="mt-3 divide-y divide-token">
          {s.modules.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <label htmlFor={`pl-m-${m.id}`} className="min-w-0 flex-1 text-body">{m.title} <span className="text-sm text-muted">({m.lessons} bài)</span></label>
              <select id={`pl-m-${m.id}`} className="input w-44" value={levels[m.id]} onChange={(e) => setLevels({ ...levels, [m.id]: e.target.value as PlacementLevel | "" })}>
                <option value="">Chưa chọn</option>
                {PLACEMENT_LEVELS.map((l) => <option key={l} value={l}>{PLACEMENT_LEVEL_LABELS[l]}</option>)}
              </select>
            </div>
          ))}
        </div>
        {unused.length > 0 && (
          <p className="mt-3 text-sm text-muted">Chưa có chương nào cho trình độ {unused.map((l) => PLACEMENT_LEVEL_LABELS[l]).join(", ")}. Sinh viên ở trình độ đó sẽ thấy dòng &ldquo;Khoá chưa có bài cho mức này&rdquo;.</p>
        )}
      </section>

      {note && <p role={note.ok ? "status" : "alert"} className={`text-body ${note.ok ? "text-success-700" : "text-danger-600"}`}>{note.text}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy || !examId} className="btn-primary">{busy ? "Đang lưu…" : "Lưu"}</button>
        {s.current && (
          <button type="button" disabled={busy} className="btn-secondary" onClick={() => window.confirm("Gỡ bài kiểm tra đầu vào khỏi khoá? Đề và bài sinh viên đã làm vẫn còn, nhưng trình độ và gợi ý bài sẽ không hiện nữa.") && void send("DELETE", null, "Đã gỡ bài kiểm tra đầu vào.")}>
            Gỡ khỏi khoá
          </button>
        )}
      </div>
    </form>
  );
}
