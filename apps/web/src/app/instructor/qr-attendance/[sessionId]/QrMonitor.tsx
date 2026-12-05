"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { QrMonitorRow, QrMonitorView } from "@feedbackme/core-lms";
import { formatDateTime } from "@/lib/datetime";
import { QR_FLAG_TEXT, qrClock, qrRequest } from "@/lib/qrAttendance";
import QrConfirm from "./QrConfirm";

const POLL_MS = 4000;

const STATUS_TEXT = { present: "Có mặt", late: "Muộn", absent: "Vắng", excused: "Có phép" } as const;

const GROUPS: Array<{ key: keyof QrMonitorView["groups"]; title: string }> = [
  { key: "present", title: "Đã có mặt" },
  { key: "working", title: "Đang làm" },
  { key: "failed", title: "Chưa đạt / chưa nộp" },
  { key: "notScanned", title: "Chưa quét" },
];

type Confirm = { kind: "end"; working: number } | { kind: "absent"; people: QrMonitorView["unmarked"] };

export default function QrMonitor({ initial }: { initial: QrMonitorView }) {
  const sessionId = initial.session.id;
  const [loaded, setLoaded] = useState(() => ({ view: initial, at: Date.now() }));
  const [now, setNow] = useState(() => Date.now());
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const refresh = useCallback(async () => {
    const r = await qrRequest<QrMonitorView>(`/api/qr-attendance/sessions/${sessionId}`);
    if (r.ok) setLoaded({ view: r.data, at: Date.now() });
    setOffline(!r.ok);
  }, [sessionId]);

  useEffect(() => {
    const poll = setInterval(refresh, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  async function act(path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    const r = await qrRequest(path, "POST", body);
    if (!r.ok) setError(r.text);
    setConfirm(null);
    setBusy(false);
    if (r.ok) await refresh();
  }

  const { view } = loaded;
  const { session, groups } = view;
  const base = `/instructor/courses/${session.courseId}/sections/${session.sectionId}`;
  const ended = session.phase === "ended";
  const intakeLeft = session.intakeRemainingMs - Math.max(0, now - loaded.at);
  const phaseText = ended
    ? "Đã kết thúc"
    : session.phase === "open" && intakeLeft > 0
      ? `Đang mở · còn nhận ${qrClock(intakeLeft)}`
      : "Chỉ nhận bài nộp";

  return (
    <main className="space-y-6">
      <header>
        <h1 className="text-h2">Điểm danh QR · {session.sectionLabel}</h1>
        <p className="text-meta mt-1">
          Buổi {formatDateTime(session.meetingStartsAt)} · {phaseText}
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {!ended && (
          <>
            <Link href={`/instructor/qr-attendance/${sessionId}/chieu`} target="_blank" className="btn-primary">
              Màn chiếu
            </Link>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => act(`/api/qr-attendance/sessions/${sessionId}/extend`)}>
              +2 phút
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirm({ kind: "end", working: groups.working.length })}>
              Kết thúc
            </button>
          </>
        )}
        {ended && (
          <Link href={`${base}/qr?buoi=${session.meetingId}`} className="btn-primary">
            Mở phiên mới
          </Link>
        )}
        {view.canMarkAbsent && view.unmarked.length > 0 && (
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirm({ kind: "absent", people: view.unmarked })}>
            Ghi vắng cho {view.unmarked.length} người chưa điểm danh
          </button>
        )}
        <Link href={`${base}/meetings/${session.meetingId}`} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
          Trang điểm danh của buổi
        </Link>
      </div>

      {error && (
        <p role="alert" className="banner-danger">
          {error}
        </p>
      )}
      {offline && <p className="banner-warning">Mất kết nối, đang hiện số liệu cũ.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g.key} className="card p-4">
            <h2 className="text-h4">
              {g.title} ({groups[g.key].length})
            </h2>
            {groups[g.key].length === 0 ? (
              <p className="text-meta mt-2">Chưa có ai.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {groups[g.key].map((r) => (
                  <Person key={r.userId} row={r} group={g.key} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <section className="text-sm text-faint">
        <h2 className="text-h4">Giới hạn</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Bạn trong lớp gửi link, ảnh mã hoặc gọi video cho người vắng: người đó mở trong khoảng 25 giây là vẫn điểm danh được, và dùng điện thoại quen của mình thì không bị gắn nhãn nào. Bật “Quét lại mã khi nộp” làm việc này khó hơn vì phải chuyển tiếp hai lần.</li>
          <li>Bạn trong lớp biết mật khẩu người vắng, mở cửa sổ ẩn danh, vẫn lọt; chỉ bị đánh dấu “máy lạ” nếu người vắng đã có lịch sử.</li>
          <li>Đổi trình duyệt (ví dụ quét bằng Zalo) có thể làm sinh viên thật bị đánh dấu “máy lạ”.</li>
          <li>Đối chiếu số người có mặt với số người đếm được trong phòng vẫn là chốt chặn cuối.</li>
        </ul>
      </section>

      {confirm?.kind === "end" && (
        <QrConfirm
          title="Kết thúc điểm danh?"
          confirmLabel="Kết thúc phiên"
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={() => act(`/api/qr-attendance/sessions/${sessionId}/end`)}
        >
          {confirm.working > 0 ? (
            <p>
              Đang có {confirm.working} người làm dở.{" "}
              {session.settings.requireRescan ? "Lượt chưa nộp sẽ thành “Chưa nộp”." : "Lượt của họ được chốt bằng các câu trả lời đã lưu."}
            </p>
          ) : (
            <p>Mã QR sẽ ngừng nhận người.</p>
          )}
        </QrConfirm>
      )}
      {confirm?.kind === "absent" && (
        <QrConfirm
          title={`Ghi vắng cho ${confirm.people.length} người?`}
          confirmLabel="Ghi vắng"
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={() => act(`/api/qr-attendance/meetings/${session.meetingId}/mark-absent`, { userIds: confirm.people.map((p) => p.userId) })}
        >
          <ul className="list-disc pl-5">
            {confirm.people.map((p) => (
              <li key={p.userId}>{p.displayName}</li>
            ))}
          </ul>
          <p>Dòng đã có không bị ghi đè. Ai có lý do thì sửa thành “Có phép” hoặc “Có mặt” ở trang điểm danh.</p>
        </QrConfirm>
      )}
    </main>
  );
}

function Person({ row, group }: { row: QrMonitorRow; group: keyof QrMonitorView["groups"] }) {
  return (
    <li className="py-2 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 break-words font-medium">{row.displayName}</span>
        <span className="shrink-0 text-faint">
          {group === "present" && row.status === "late" ? "Muộn · " : ""}
          {row.correctCount !== null ? `đúng ${row.correctCount}/${row.total}` : ""}
        </span>
      </div>
      {row.conflict && row.status && <p className="text-amber-700 dark:text-amber-400">đã quét QR, đang ghi là {STATUS_TEXT[row.status]}</p>}
      {row.flags.length > 0 && (
        <p className="text-amber-700 dark:text-amber-400">Nên kiểm tra: {row.flags.map((f) => QR_FLAG_TEXT[f]).join(", ")}</p>
      )}
    </li>
  );
}
