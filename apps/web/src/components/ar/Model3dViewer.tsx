"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { ModelKey, Turntable } from "@/lib/ar/models3d";
import TurntableViewer from "./TurntableViewer";
import type { Viewer } from "./stage3d";
import "./ar.css";

/**
 * Mô hình 3D xem ngay trên trang, không cần camera: kéo hoặc ←/→ để xoay, bấm để nó cử động. Trong lúc dựng thì hiện ảnh chụp;
 * máy không vẽ được 3D thì dùng vòng quay dựng sẵn (`fallback`), không có nữa thì giữ ảnh chụp.
 */
export default function Model3dViewer({ model, poster, term, fallback }: { model: ModelKey; poster?: string; term: string; fallback?: Turntable }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [state, setState] = useState<"loading" | "on" | "failed">("loading");
  const label = `${t("practice.ar.view3d.label")}: ${term}`;

  useEffect(() => {
    let left = false;
    void import("./stage3d")
      .then(({ openViewer }) => {
        if (left || !canvas.current) return;
        viewer.current = openViewer(canvas.current, model);
        setState("on");
      })
      .catch(() => !left && setState("failed"));
    return () => {
      left = true;
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, [model]);

  if (state === "failed" && fallback) return <TurntableViewer {...fallback} label={label} hint={t("practice.ar.view3d.hint")} />;
  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="ar-view">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ, tĩnh, nằm dưới khung vẽ */}
        {poster && state !== "on" && <img src={poster} alt={term} />}
        {state !== "failed" && (
          <canvas
            ref={canvas}
            role="img"
            tabIndex={0}
            aria-label={label}
            data-state={state}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 0.15 : e.key === "ArrowLeft" ? -0.15 : 0;
              if (step) viewer.current?.turn(step);
              else if (e.key === "Enter" || e.key === " ") viewer.current?.act();
              else return;
              e.preventDefault();
            }}
          />
        )}
        {state === "loading" && <p role="status" className="ar-view-wait">{t("practice.ar.view3d.loading")}</p>}
      </div>
      {state !== "failed" && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-secondary" disabled={state !== "on"} onClick={() => viewer.current?.act()}>
            {t("practice.ar.view3d.act")}
          </button>
          <p className="text-caption text-muted w-full text-center">{t("practice.ar.view3d.hint")}</p>
        </div>
      )}
    </div>
  );
}
