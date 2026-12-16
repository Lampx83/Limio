"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Thẻ một bước bấm được: mở ô xem nội dung bước đó theo từng Book (trang «từng mục» của giáo trình, chế độ chỉ có ô xem).
 * Trang cũ có ô này, trang quản trị chung (#459) chưa gắn lại (thầy Lâm 13/12/2026).
 */
export function StepPeek({ src, title, className, children }: { src: string; title: string; className: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open) return;
    ref.current?.showModal();
    // Esc hay nút × bấm bên trong khung thì trang con báo ra để đóng
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data === "xem-peek-close") ref.current?.close();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open]);

  return (
    <>
      <div className={`${className} cursor-pointer hover:ring-2 hover:ring-sky-400`} onClick={() => setOpen(true)}>
        {children}
        <button type="button" className="link mt-1 text-xs" aria-haspopup="dialog" aria-label={`Xem nội dung: ${title}`}>
          Xem nội dung
        </button>
      </div>
      {open && (
        <dialog
          ref={ref}
          aria-label={title}
          onClose={() => setOpen(false)}
          onClick={(e) => e.target === ref.current && ref.current?.close()}
          className="h-[92vh] w-[min(90rem,96vw)] max-w-none rounded-lg border border-token bg-white p-0 backdrop:bg-black/60"
        >
          <iframe src={src} title={title} className="h-full w-full rounded-lg" />
        </dialog>
      )}
    </>
  );
}
