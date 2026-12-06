"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { frameAfterDrag, frameUrls, stepFrame } from "@/lib/ar/turntable";

/** Bề ngang kéo để quay đủ một vòng; điện thoại hẹp thì dùng bề ngang khung. */
const PX_PER_TURN = 360;
const AUTO_MS = 90;

/**
 * «Xem 360°»: nhân vật quay khi kéo chuột hoặc ngón tay, hoặc phím ←/→. Tự quay chậm cho đến khi người dùng chạm vào
 * (không tự quay nếu máy đặt giảm chuyển động). Không cần camera, không cần thư viện 3D.
 */
export default function TurntableViewer({ base, frames, ext = "webp", label, hint }: { base: string; frames: number; ext?: "webp" | "png"; label: string; hint: string }) {
  const urls = useMemo(() => frameUrls(base, frames, ext), [base, frames, ext]);
  const [frame, setFrame] = useState(0);
  const touched = useRef(false);
  const drag = useRef<{ x: number; frame: number } | null>(null);

  useEffect(() => {
    urls.forEach((u) => (new Image().src = u));
  }, [urls]);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!touched.current && !document.hidden) setFrame((f) => stepFrame(f, 1, frames));
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [frames]);

  const width = (el: HTMLElement) => Math.min(PX_PER_TURN, Math.max(160, el.clientWidth));

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, frames - 1)}
      aria-valuenow={frame}
      className="relative mx-auto w-full max-w-md cursor-grab select-none rounded-xl bg-[radial-gradient(ellipse_at_50%_35%,#fff8ec,#e9dcc6)] pb-6 pt-4 outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:cursor-grabbing"
      style={{ touchAction: "pan-y" }}
      onPointerDown={(e) => {
        touched.current = true;
        drag.current = { x: e.clientX, frame };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) setFrame(frameAfterDrag(d.frame, e.clientX - d.x, frames, width(e.currentTarget)));
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        const step = e.key === "ArrowRight" ? -1 : e.key === "ArrowLeft" ? 1 : 0;
        if (!step) return;
        e.preventDefault();
        touched.current = true;
        setFrame((f) => stepFrame(f, step, frames));
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- khung hình dựng sẵn, đổi liên tục khi quay */}
      <img src={urls[frame]} alt={label} draggable={false} className="mx-auto block aspect-square w-full max-w-sm object-contain" />
      <div aria-hidden className="mx-auto -mt-3 h-3 w-1/2 rounded-full bg-black/20 blur-md" />
      <p className="text-caption text-muted mt-3 text-center">{hint}</p>
    </div>
  );
}
