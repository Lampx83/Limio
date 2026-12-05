"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { parseQrEntryUrl, qrRequest } from "@/lib/qrAttendance";
import { startQrCamera } from "@/lib/qrCamera";

/** Quét lại mã đang chiếu ngay trong trang để được nộp. */
export default function InPageScanner({
  sessionId,
  onScanned,
  onFailed,
  onClose,
}: {
  sessionId: string;
  onScanned: () => void;
  /** Lỗi mà quét tiếp cũng vô ích (phiên đã đóng, hết giờ…). */
  onFailed: (text: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Cha dựng lại hàm mỗi giây (đồng hồ); camera không được mở lại theo.
  const handlers = useRef({ onScanned, onFailed });
  handlers.current = { onScanned, onFailed };

  useEffect(() => {
    // Camera đọc cùng một mã nhiều lần mỗi giây: mỗi mã chỉ gửi một lần.
    let tried: string | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const stop = startQrCamera(
      videoRef.current!,
      async (text) => {
        const code = parseQrEntryUrl(text);
        if (!code || code.sessionId !== sessionId) {
          setMessage("Đây không phải mã điểm danh của buổi này.");
          return false;
        }
        if (text === tried) return false;
        tried = text;
        const r = await qrRequest(`/api/qr-attendance/sessions/${sessionId}/rescan`, "POST", { slot: code.slot, sig: code.sig });
        if (r.ok) {
          handlers.current.onScanned();
          return true;
        }
        if (r.error === "rescan_same_cycle" || r.error === "code_expired") {
          setMessage(r.text);
          return false;
        }
        if (r.status === 0 || r.status === 429 || r.status >= 500) {
          setMessage(r.text);
          timer = setTimeout(() => (tried = null), 2000);
          return false;
        }
        handlers.current.onFailed(r.text);
        return true;
      },
      () => setMessage("Không mở được camera. Hãy quét mã bằng camera điện thoại và mở bằng trình duyệt này."),
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [sessionId]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Quét mã để nộp" className="fixed inset-0 z-[100] flex flex-col bg-black">
      <div className="flex items-center justify-between p-4 text-white">
        <span className="font-semibold">Quét mã để nộp</span>
        <button type="button" onClick={onClose} aria-label="Đóng" className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="relative flex-1">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-4 border-white/80" />
      </div>
      <p role="status" className="p-4 text-center text-sm text-white">
        {message ?? "Đưa mã đang chiếu trên màn hình lớp vào khung hình."}
      </p>
    </div>,
    document.body,
  );
}
