"use client";

import { useState, type ReactNode } from "react";
import { ROOM_FONT_LABEL, ROOM_FONT_SIZES, ROOM_FONT_ZOOM, type RoomFontSize } from "@/lib/examRoomPrefs";

/**
 * Khung phòng thi chung cho Thi thử và Luyện đề: thanh đầu, cột số câu bên trái (từ `lg`), ngăn kéo "Số câu" ở màn hẹp,
 * chọn cỡ chữ cho vùng nội dung. Chỉ BỌC nội dung của trình thi, không đổi logic của chúng.
 * docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md (AC1, AC4, AC6).
 */
export default function ExamRoomFrame({
  rail,
  top,
  fontSize,
  onFontSize,
  siteHeader = false,
  children,
}: {
  /** Nội dung cột trái; nhận hàm đóng ngăn kéo để đóng sau khi chọn câu. */
  rail: (close: () => void) => ReactNode;
  top: ReactNode;
  fontSize: RoomFontSize;
  onFontSize: (v: RoomFontSize) => void;
  /** Có thanh hệ thống (header của Limio) phía trên không: Luyện đề có, phòng thi thử thì ẩn. Quyết định điểm dính. */
  siteHeader?: boolean;
  children: ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const close = () => setDrawer(false);
  return (
    <div data-testid="exam-room-frame">
      <div className={`exam-sticky-strip sticky ${siteHeader ? "top-[74px]" : "top-0"} z-20 -mx-4 mb-3 border-b border-default bg-white/95 px-4 py-3 backdrop-blur`}>
        {top}
      </div>
      <div className="mb-3 flex justify-end">
        <div className="flex items-center gap-1 text-sm" role="group" aria-label="Cỡ chữ">
          <span className="mr-1 text-xs text-faint">Cỡ chữ</span>
          {ROOM_FONT_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onFontSize(s)}
              aria-pressed={fontSize === s}
              className={`rounded-lg border px-2.5 py-0.5 ${
                fontSize === s ? "border-[rgb(var(--brand))] bg-[rgb(var(--brand))] text-white" : "border-token"
              }`}
            >
              {ROOM_FONT_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {/* Màn hẹp: nút nổi mở ngăn kéo số câu, luôn với tới được dù đang cuộn. */}
      <button
        type="button"
        onClick={() => setDrawer(true)}
        aria-expanded={drawer}
        className="exam-palette-strip fixed bottom-4 left-4 z-30 rounded-full border border-token bg-[rgb(var(--surface))] px-4 py-2 text-sm font-medium shadow-lg lg:hidden"
      >
        Số câu
      </button>

      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className={`sticky ${siteHeader ? "top-[11.5rem] max-h-[calc(100vh-12.5rem)]" : "top-32 max-h-[calc(100vh-9rem)]"} overflow-y-auto rounded-xl border border-token bg-[rgb(var(--surface))] p-3`}>
            {rail(close)}
          </div>
        </aside>
        <div className="min-w-0" style={fontSize === "md" ? undefined : { zoom: ROOM_FONT_ZOOM[fontSize] }}>
          {children}
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Số câu">
          <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/50" onClick={close} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-[rgb(var(--surface))] p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Số câu</p>
              <button type="button" onClick={close} className="rounded-lg border border-token px-2 py-0.5 text-sm">
                Đóng
              </button>
            </div>
            {rail(close)}
          </div>
        </div>
      )}
    </div>
  );
}
