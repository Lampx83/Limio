"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/apiUrl";
import { attendanceErrorText } from "@/lib/attendanceErrors";
import { formatDateTime } from "@/lib/datetime";
import { CELL, type CellStatus, type QuizScore } from "./cells";

const CHOICES = ["present", "late", "absent", "excused"] as const;

const SAVE_TIMEOUT_MS = 15_000;

/** Sửa tay trạng thái của một sinh viên ở một buổi; bấm trạng thái nào là lưu ngay. */
export default function AttendanceCellDialog({
  meetingId,
  startsAt,
  userId,
  name,
  current,
  score,
  onSaved,
  onClose,
}: {
  meetingId: string;
  startsAt: string;
  userId: string;
  name: string;
  current: CellStatus;
  score: QuizScore;
  onSaved: (status: NonNullable<CellStatus>) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (status: NonNullable<CellStatus>) => {
    if (busy) return;
    if (status === current) return onClose();
    setBusy(true);
    setError(null);
    // Mạng treo thì không để giảng viên kẹt trong hộp: đang lưu nên chưa đóng được.
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), SAVE_TIMEOUT_MS);
    try {
      const r = await fetch(apiUrl(`/api/meetings/${meetingId}/attendance`), {
        signal: abort.signal,
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ entries: [{ userId, status }] }),
      });
      if (r.ok) return onSaved(status);
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      setError(attendanceErrorText(body.error));
    } catch {
      setError(
        abort.signal.aborted
          ? "Mạng quá chậm nên chưa chắc đã lưu. Bấm lại trạng thái để lưu."
          : "Chưa lưu được vì mạng không ổn định. Bấm lại trạng thái khi có mạng.",
      );
    } finally {
      clearTimeout(timer);
    }
    setBusy(false);
  };

  // Không dùng `disabled` khi đang lưu: nút bị khoá sẽ mất con trỏ và phím Esc không còn tới hộp.
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Điểm danh ${name}`}
      // Cú nhấp thứ hai của nhấp đúp vào ô rơi vào hộp vừa mở: bỏ qua, kẻo lưu nhầm trạng thái nằm dưới con trỏ.
      onClickCapture={(e) => {
        if (e.detail > 1) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 p-4 sm:items-center"
    >
      <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-xl bg-[rgb(var(--surface))] p-5 text-left shadow-xl">
        <h2 className="text-h3">{name}</h2>
        <p className="mt-1 text-sm text-muted">
          Buổi {formatDateTime(startsAt)} · Hiện tại: {CELL[current ?? "none"].text}
        </p>
        {score && (
          <p className="mt-1 text-sm text-muted">
            Quiz {score.correct}/{score.total} câu đúng
          </p>
        )}
        {error && (
          <div role="alert" className="banner-danger mt-3 text-sm">
            {error}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2" aria-busy={busy}>
          {CHOICES.map((status) => (
            <button
              key={status}
              type="button"
              autoFocus={status === (current ?? "present")}
              aria-pressed={status === current}
              aria-disabled={busy}
              onClick={() => pick(status)}
              className={`min-h-11 rounded-lg border text-sm font-medium aria-disabled:opacity-60 ${
                status === current ? `${CELL[status].tone} border-current` : "border-token text-muted hover:bg-[rgb(var(--surface-muted))]"
              }`}
            >
              {CELL[status].text}
            </button>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn-secondary" onClick={() => !busy && onClose()}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
