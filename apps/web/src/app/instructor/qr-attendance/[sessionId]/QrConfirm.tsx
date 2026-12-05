"use client";

import type { ReactNode } from "react";

/** Hộp xác nhận cho hai thao tác không lùi được của giảng viên: kết thúc phiên, ghi vắng. */
export default function QrConfirm({
  title,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 text-left text-slate-900 shadow-xl dark:bg-slate-900 dark:text-slate-100">
        <h2 className="text-h3">{title}</h2>
        <div className="mt-3 space-y-2 text-sm">{children}</div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Không
          </button>
          <button type="button" className="btn-primary" onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
