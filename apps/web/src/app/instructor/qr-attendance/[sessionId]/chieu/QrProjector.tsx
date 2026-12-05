"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { QrProjectorView } from "@feedbackme/core-lms";
import { withBasePath } from "@/lib/apiUrl";
import { formatDateTime } from "@/lib/datetime";
import { QR_CYCLE_MS, qrClock, qrEntryUrl, qrRequest } from "@/lib/qrAttendance";
import QrConfirm from "../QrConfirm";

/** Nhịp tải lại tối đa, để các con số trên màn chiếu không đứng yên cả chu kỳ mã. */
const POLL_MS = 3000;

const qrSize = () => Math.max(220, Math.min(window.innerWidth - 48, window.innerHeight - 340, 640));

export default function QrProjector({ sessionId }: { sessionId: string }) {
  const [loaded, setLoaded] = useState<{ view: QrProjectorView; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [size, setSize] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await qrRequest<QrProjectorView>(`/api/qr-attendance/sessions/${sessionId}/projector`);
    if (!r.ok) {
      if (r.status >= 400 && r.status < 500) setError(r.text);
      return null;
    }
    setLoaded({ view: r.data, at: Date.now() });
    setNow(Date.now());
    return r.data;
  }, [sessionId]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      const data = await load();
      if (stopped) return;
      // Mã sắp đổi thì hỏi lại đúng lúc đổi.
      const next = data?.code ? Math.min(POLL_MS, data.code.remainingMs + 50) : POLL_MS;
      timer = setTimeout(loop, Math.max(250, next));
    };
    void loop();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [load]);

  useEffect(() => {
    const fit = () => setSize(qrSize());
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  async function act(action: "extend" | "end") {
    setBusy(true);
    setError(null);
    const r = await qrRequest(`/api/qr-attendance/sessions/${sessionId}/${action}`, "POST");
    if (!r.ok) setError(r.text);
    setConfirmEnd(false);
    setBusy(false);
    await load();
  }

  if (size === null) return null;

  const view = loaded?.view;
  const elapsed = loaded ? Math.max(0, now - loaded.at) : 0;
  // Mất mạng quá một chu kỳ: mã đang hiện chắc chắn đã hết hạn.
  const stale = elapsed > QR_CYCLE_MS;
  const ended = view?.phase === "ended";
  const code = view?.code && !stale && !ended ? view.code : null;
  const intakeLeft = view ? view.intakeRemainingMs - elapsed : 0;

  // Gắn thẳng vào body để không bị khung trang giảng viên che hay nhốt.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 overflow-y-auto bg-white p-4 text-center text-slate-900">
      {!view ? (
        <p className="text-2xl">{error ?? "Đang tải mã…"}</p>
      ) : (
        <>
          <h1 className="text-2xl font-bold sm:text-3xl">
            Điểm danh · {view.sectionLabel} · Buổi {formatDateTime(view.meetingStartsAt)}
          </h1>
          {ended ? (
            <p className="text-4xl font-bold">Đã kết thúc</p>
          ) : code ? (
            <>
              <QRCodeSVG value={qrEntryUrl(window.location.origin, withBasePath(""), sessionId, code.slot, code.sig)} size={size} level="M" marginSize={2} />
              <p className="text-xl text-slate-600">đổi sau {Math.max(0, Math.ceil((code.remainingMs - elapsed) / 1000))} giây</p>
            </>
          ) : (
            <p role="alert" className="text-2xl font-semibold text-red-700">
              Mất kết nối. Đang thử lại…
            </p>
          )}
          {view.phase === "submit_only" && <p className="text-xl font-semibold">Chỉ nhận bài nộp</p>}
          <p className="text-2xl font-semibold sm:text-3xl">
            Đã có mặt {view.counts.present}/{view.counts.roster} · Đang làm {view.counts.working}
          </p>
          <p className="text-lg text-slate-600">
            Nên kiểm tra {view.counts.toCheck}
            {view.phase === "open" && intakeLeft > 0 ? ` · còn nhận ${qrClock(intakeLeft)}` : ""}
          </p>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          {ended ? (
            <Link href={`/instructor/qr-attendance/${sessionId}`} className="btn-primary">
              Về màn theo dõi
            </Link>
          ) : (
            <div className="flex gap-3">
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => act("extend")}>
                +2 phút
              </button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmEnd(true)}>
                Kết thúc
              </button>
            </div>
          )}
          {confirmEnd && (
            <QrConfirm title="Kết thúc điểm danh?" confirmLabel="Kết thúc phiên" busy={busy} onCancel={() => setConfirmEnd(false)} onConfirm={() => act("end")}>
              <p>{view.counts.working > 0 ? `Đang có ${view.counts.working} người làm dở. Kết thúc sẽ chốt lượt của họ ngay.` : "Mã QR sẽ ngừng nhận người."}</p>
            </QrConfirm>
          )}
        </>
      )}
    </div>,
    document.body,
  );
}
