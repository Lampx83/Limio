"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AttendanceEditLock, CourseAttendanceOverview } from "@feedbackme/core-lms";
import { UserAvatar } from "@/components/ui";
import { apiUrl } from "@/lib/apiUrl";
import { filterSortRows, meetingColumnLabels, overviewTotals, type OverviewSort } from "@/lib/attendanceOverviewView";
import AttendanceCellDialog from "./AttendanceCellDialog";
import { CELL, LOCK_TEXT, cellText, type CellStatus, type QuizScore } from "./cells";

const percent = (rate: number | null) => (rate === null ? "—" : `${Math.round(rate * 100)}%`);

const MARK_CLASS = "inline-flex h-7 min-w-7 items-center justify-center whitespace-nowrap rounded-lg px-2 text-xs font-semibold tabular-nums";

export default function AttendanceOverviewTable({ view }: { view: CourseAttendanceOverview }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<OverviewSort>({ key: "name", dir: "asc" });
  const [editing, setEditing] = useState<{ userId: string; meetingId: string; cell: HTMLButtonElement } | null>(null);
  // Ô vừa lưu hiện ngay; dữ liệu mới từ máy chủ (`view` đổi) thì bỏ phần tạm này.
  const [saved, setSaved] = useState<{ view: CourseAttendanceOverview; cells: Record<string, CellStatus> }>({ view, cells: {} });

  if (view.selected === null) return <p className="mt-6 text-sm text-muted">Chưa có lớp nào để xem.</p>;

  const all = view.selected === "all";
  const totals = overviewTotals(view.rows);
  const rows = filterSortRows(view.rows, query, sort);
  const labels = meetingColumnLabels(view.meetings.map((m) => m.startsAt));
  const cellKey = (userId: string, meetingId: string) => `${meetingId}:${userId}`;
  const statusAt = (userId: string, k: number): CellStatus => {
    const patched = saved.view === view ? saved.cells[cellKey(userId, view.meetings[k]!.id)] : undefined;
    return patched ?? view.rows.find((r) => r.userId === userId)?.cells[k] ?? null;
  };
  const editingIndex = editing ? view.meetings.findIndex((m) => m.id === editing.meetingId) : -1;
  const editingRow = editing ? view.rows.find((r) => r.userId === editing.userId) : undefined;
  const closeEditor = () => {
    editing?.cell.focus();
    setEditing(null);
  };
  const hasLock = (lock: AttendanceEditLock | null) => view.meetings.some((m) => m.lock === lock);
  const toggle = (key: OverviewSort["key"]) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "absent" ? "desc" : "asc" }));
  const sortable = (key: OverviewSort["key"], label: string) => (
    <button type="button" onClick={() => toggle(key)} className="inline-flex items-center gap-1 font-medium hover:text-[rgb(var(--text))]">
      {label}
      <span className="text-[10px]">{sort.key === key ? (sort.dir === "asc" ? "▲" : "▼") : ""}</span>
    </button>
  );
  const ariaSort = (key: OverviewSort["key"]) => (sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined);

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Stat value={totals.learners} label="Sinh viên" tone="text-brand-600" />
        <Stat value={view.meetingCount} label="Buổi" tone="text-brand-600" />
        <Stat value={percent(totals.rate)} label="Chuyên cần" tone="text-success-600" />
        <Stat value={totals.attention} label="Cần chú ý" tone={totals.attention > 0 ? "text-accent-600" : "text-success-600"} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên, email..."
          aria-label="Tìm sinh viên"
          className="input w-full max-w-xs"
        />
        {view.sections.length > 1 && (
          <select
            aria-label="Lớp"
            value={view.selected}
            onChange={(e) => router.push(`/instructor/courses/${view.courseId}/diem-danh?lop=${e.target.value}`)}
            className="input w-auto max-w-[14rem]"
          >
            {view.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
            <option value="all">Tất cả lớp</option>
          </select>
        )}
        <span className="text-xs text-faint">
          Hiển thị {rows.length}/{view.rows.length}
        </span>
        {view.rows.length > 0 && (
          // Tệp theo lớp đang chọn, đủ mọi sinh viên: ô tìm chỉ lọc trên màn hình.
          <a
            href={apiUrl(`/api/courses/${view.courseId}/attendance-export?lop=${view.selected}`)}
            download
            className="btn-secondary btn-sm ml-auto"
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            Xuất Excel
          </a>
        )}
      </div>

      {all && <p className="mt-2 text-xs text-muted">Mỗi lớp có lịch riêng: chọn một lớp để xem và sửa từng buổi.</p>}
      {view.meetingCount === 0 && <p className="mt-3 text-sm text-muted">Chưa có buổi nào đã diễn ra.</p>}

      {view.rows.length === 0 ? (
        <p className="mt-4 rounded border border-dashed border-default p-6 text-center text-sm text-faint">Lớp chưa có học viên nào.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl border border-token bg-[rgb(var(--surface))]">
          <table className="w-full text-sm">
            <thead className="bg-[rgb(var(--surface-muted))] text-left text-xs text-faint">
              <tr className="border-b border-token">
                <th className="px-3 py-2 font-medium">STT</th>
                <th className="sticky left-0 z-10 bg-[rgb(var(--surface-muted))] px-3 py-2" aria-sort={ariaSort("name")}>
                  {sortable("name", "Sinh viên")}
                </th>
                {all && <th className="px-3 py-2 font-medium">Lớp</th>}
                {view.meetings.map((m, i) => (
                  <th key={m.id} className="px-1.5 py-2 text-center font-medium">
                    <MeetingHeading
                      href={`/instructor/courses/${view.courseId}/sections/${m.sectionId}/meetings/${m.id}`}
                      lock={m.lock}
                      {...labels[i]!}
                    />
                  </th>
                ))}
                <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Có mặt</th>
                <th className="px-3 py-2 text-right font-medium">Muộn</th>
                <th className="px-3 py-2 text-right" aria-sort={ariaSort("absent")}>
                  {sortable("absent", "Vắng")}
                </th>
                <th className="whitespace-nowrap px-3 py-2 text-right font-medium">Có phép</th>
                <th className="whitespace-nowrap px-3 py-2 text-right" aria-sort={ariaSort("rate")}>
                  {sortable("rate", "Chuyên cần")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-token">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8 + view.meetings.length} className="px-3 py-6 text-center text-faint">
                    Không tìm thấy sinh viên khớp ô tìm.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  // Cột tên đứng yên khi cuộn ngang nên cần nền đặc, cùng màu với dòng.
                  const bg = r.needsAttention ? "bg-yellow-50 dark:bg-yellow-950" : "bg-[rgb(var(--surface))]";
                  return (
                    <tr key={r.userId} className={bg}>
                      <td className="px-3 py-2 tabular-nums text-muted">{i + 1}</td>
                      <td className={`sticky left-0 z-10 px-3 py-2 ${bg}`}>
                        <div className="flex items-center gap-2">
                          <span className="hidden sm:block">
                            <UserAvatar name={r.displayName} size="sm" />
                          </span>
                          <div className="w-32 min-w-0 sm:w-48">
                            <p className="truncate font-medium leading-tight">{r.displayName}</p>
                            <p className="truncate text-xs text-faint">{r.email}</p>
                            {r.needsAttention && (
                              <p className="text-xs text-yellow-800 dark:text-yellow-300">Vắng {r.consecutiveAbsent} buổi liên tiếp</p>
                            )}
                          </div>
                        </div>
                      </td>
                      {all && <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{r.sectionLabel}</td>}
                      {view.meetings.map((m, k) => {
                        const status = statusAt(r.userId, k);
                        const label = labels[k]!;
                        const score = r.scores[k] ?? null;
                        return (
                          <td key={m.id} className="px-1 py-1 text-center">
                            {m.lock ? (
                              <span className="inline-flex h-11 min-w-11 items-center justify-center sm:h-9 sm:min-w-9">
                                <Mark status={status} score={score} lock={m.lock} />
                              </span>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Sửa điểm danh ${r.displayName}, buổi ${label.day}${label.time ? ` ${label.time}` : ""}: ${cellText(status, score)}`}
                                onClick={(e) => setEditing({ userId: r.userId, meetingId: m.id, cell: e.currentTarget })}
                                className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-transparent hover:border-token hover:bg-[rgb(var(--surface-muted))] sm:h-9 sm:min-w-9"
                              >
                                <Mark status={status} score={score} />
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right tabular-nums">{r.present}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.late}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.absent}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.excused}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{percent(r.attendedRate)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      <ul className="mt-3 text-xs text-muted" aria-label="Chú giải">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`${MARK_CLASS} ${CELL.none.tone}`}>
            –
          </span>
          {CELL.none.text}
        </li>
      </ul>
      <p className="mt-2 text-xs text-faint">
        Chuyên cần = (có mặt + muộn) / (có mặt + muộn + vắng). Có phép và chưa điểm danh không tính.
      </p>
      {view.rows.some((r) => r.scores.some(Boolean)) && (
        <p className="mt-1 text-xs text-faint">Ô có số là điểm quiz (số câu đúng / số câu); màu nền là trạng thái điểm danh.</p>
      )}
      {view.meetings.length > 0 && (
        <p className="mt-1 text-xs text-faint">
          {[
            hasLock(null) && "Bấm vào một ô để sửa điểm danh.",
            hasLock("closed") && "Buổi quá 7 ngày chỉ xem được.",
            hasLock("not_assigned") && "Buổi không xếp thầy/cô dạy chỉ xem được.",
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      )}

      {editing && editingRow && editingIndex >= 0 && (
        <AttendanceCellDialog
          key={cellKey(editing.userId, editing.meetingId)}
          meetingId={editing.meetingId}
          startsAt={view.meetings[editingIndex]!.startsAt}
          userId={editing.userId}
          name={editingRow.displayName}
          current={statusAt(editing.userId, editingIndex)}
          score={editingRow.scores[editingIndex] ?? null}
          onClose={closeEditor}
          onSaved={(status) => {
            setSaved((s) => ({ view, cells: { ...(s.view === view ? s.cells : {}), [cellKey(editing.userId, editing.meetingId)]: status } }));
            closeEditor();
            router.refresh();
          }}
        />
      )}
    </>
  );
}

function MeetingHeading({ href, lock, day, time }: { href: string; lock: AttendanceEditLock | null; day: string; time: string | null }) {
  const className = "inline-block min-w-11 whitespace-nowrap tabular-nums";
  const label = (
    <>
      {day}
      {time && <span className="block text-[10px]">{time}</span>}
    </>
  );
  // Không được xếp dạy buổi này thì trang buổi đẩy ra ngay, nên không đặt liên kết.
  if (lock === "not_assigned") {
    return (
      <span title={LOCK_TEXT[lock]} className={className}>
        {label}
      </span>
    );
  }
  return (
    <Link
      href={href}
      prefetch={false}
      title={lock ? `Mở trang điểm danh của buổi · ${LOCK_TEXT[lock]}` : "Mở trang điểm danh của buổi"}
      className={`${className} hover:text-[rgb(var(--text))] hover:underline`}
    >
      {label}
    </Link>
  );
}

function Mark({ status, score, lock }: { status: CellStatus; score: QuizScore; lock?: AttendanceEditLock }) {
  const c = CELL[status ?? "none"];
  const text = cellText(status, score);
  // Có điểm quiz thì số đứng thay ký hiệu, màu nền vẫn nói trạng thái; chưa điểm danh thì viền để số không chìm.
  const tone = score && !status ? "border border-token text-muted" : c.tone;
  return (
    <span data-cell role="img" aria-label={text} title={lock ? `${text} · ${LOCK_TEXT[lock]}` : text} className={`${MARK_CLASS} ${tone}`}>
      {score ? `${score.correct}/${score.total}` : status ? c.text : "–"}
    </span>
  );
}

function Stat({ value, label, tone }: { value: number | string; label: string; tone: string }) {
  return (
    <div data-stat className="card">
      <div className={`h-display text-2xl font-bold tabular-nums ${tone}`}>{value}</div>
      <div className="mt-1 text-xs text-muted sm:text-sm">{label}</div>
    </div>
  );
}
