"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ScanLine, X } from "lucide-react";
import { withBasePath } from "@/lib/apiUrl";
import { startQrCamera } from "@/lib/qrCamera";
import { parseScanTarget } from "@/lib/scanTarget";

/**
 * Nút quét QR dùng chung cho thi, vấn đáp và điểm danh — chỉ hiện ở mobile (`sm:hidden`),
 * đặt cạnh chuông thông báo trên header. Không biết trước QR thuộc loại nào:
 * nội dung QR quyết định đích đến (xem `parseScanTarget`). Đọc camera ở `lib/qrCamera`.
 */
export default function ScanQrButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    return startQrCamera(
      videoRef.current!,
      (value) => {
        const target = parseScanTarget(value);
        if (!target) {
          setErr("QR này không phải mã vào thi, vấn đáp hay điểm danh. Hãy quét QR do giám thị hoặc giảng viên cung cấp.");
          return false;
        }
        setOpen(false);
        // Link điểm danh đi qua một route đặt cookie rồi chuyển hướng: phải tải thẳng, kèm tiền tố đường dẫn.
        if (target.hard) window.location.assign(withBasePath(target.path));
        else router.push(target.path);
        return true;
      },
      (reason) =>
        setErr(
          reason === "unsupported"
            ? "Trình duyệt không hỗ trợ mở camera. Hãy nhập mã thủ công."
            : "Không mở được camera. Hãy cấp quyền camera cho trình duyệt rồi thử lại.",
        ),
    );
  }, [open, router]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Quét QR"
        title="Quét QR vào thi, vấn đáp hoặc điểm danh"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 sm:hidden"
      >
        <ScanLine className="h-5 w-5" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quét QR"
            className="fixed inset-0 z-50 flex flex-col bg-black"
          >
            <div className="flex items-center justify-between p-4 text-white">
              <span className="font-semibold">Quét QR</span>
              <button
                type="button"
                onClick={close}
                aria-label="Đóng"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative flex-1">
              <video
                ref={videoRef}
                playsInline
                muted
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-4 border-white/80" />
            </div>
            <div className="p-4 text-center text-sm text-white">
              {err ?? "Đưa mã QR của ca thi, buổi vấn đáp hoặc điểm danh vào khung hình."}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
