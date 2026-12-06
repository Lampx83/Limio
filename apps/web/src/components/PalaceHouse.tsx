"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import "./palace.css";

export interface PalaceHouseRoom {
  lessonId: string;
  title: string;
  loci: { itemId: string; term: string; meaning: string; audioUrl?: string; imageUrl?: string }[];
}
type Locus = PalaceHouseRoom["loci"][number];

/** Hướng nhìn theo số lần quay phải tính từ tường trái: trái → trước → phải → cửa. */
const WALLS = ["left", "front", "right", "door"] as const;

/**
 * «Nhà 3D của Rosie» (docs/tieu-chi/nha-3d.md): đứng giữa phòng, quay nhìn từng bức tường; mỗi bức treo một thành ngữ.
 * Phòng dựng bằng CSS 3D, không cần thư viện. Chế độ «nhớ lại» giấu hình và tên: người học tự nhớ ở chỗ đó treo gì.
 */
export default function PalaceHouse({ courseId, rooms }: { courseId: string; rooms: PalaceHouseRoom[] }) {
  const t = useT();
  const [room, setRoom] = useState(0);
  const [turns, setTurns] = useState(0);
  const [recall, setRecall] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState<Record<string, "saving" | "saved" | "failed">>({});
  // Cùng một lần trả lời giữ nguyên mã, để bấm lại sau lỗi mạng không ghi hai lần.
  const ids = useRef<Record<string, string>>({});
  const drag = useRef<number | null>(null);
  const here = rooms[room]!;
  const facing = ((turns % 4) + 4) % 4;

  const walk = (next: number) => {
    setRoom(next);
    setTurns(0);
    setOpen(new Set());
  };
  const mode = (next: boolean) => {
    setRecall(next);
    setOpen(new Set());
    setSent({});
    ids.current = {};
  };
  const look = (l: Locus) => {
    setOpen((o) => new Set(o).add(l.itemId));
    if (l.audioUrl) void new Audio(l.audioUrl).play()?.catch(() => undefined);
  };
  const answer = async (itemId: string, remembered: boolean) => {
    setSent((s) => ({ ...s, [itemId]: "saving" }));
    const recallId = (ids.current[`${itemId}:${remembered}`] ??= crypto.randomUUID());
    let ok = false;
    try {
      const res = await fetch(`/api/courses/${courseId}/palace/recall`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId, remembered, recallId }) });
      ok = res.ok;
    } catch {
      /* mất mạng: báo như lỗi máy chủ */
    }
    setSent((s) => ({ ...s, [itemId]: ok ? "saved" : "failed" }));
  };

  const hung = (l: Locus, tab: number) => {
    const shown = open.has(l.itemId);
    const state = sent[l.itemId];
    return (
      <div key={l.itemId} className="pl-hung">
        {recall && !shown ? (
          <button type="button" tabIndex={tab} className="pl-frame pl-covered" onClick={() => look(l)}>
            <span aria-hidden="true">?</span>
            <span>{t("practice.palace.show")}</span>
          </button>
        ) : (
          <>
            <button type="button" tabIndex={tab} data-picture className="pl-frame" onClick={() => look(l)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- hình bài học, cần đăng nhập nên không qua bộ tối ưu */}
              {l.imageUrl && <img src={l.imageUrl} alt="" />}
              <strong>{l.term}</strong>
            </button>
            {shown && <p className="pl-meaning">{l.meaning}</p>}
            {recall && shown && state !== "saved" && (
              <div className="pl-answers">
                <button type="button" tabIndex={tab} disabled={state === "saving"} className="btn-secondary" onClick={() => void answer(l.itemId, true)}>
                  {t("practice.palace.remembered")}
                </button>
                <button type="button" tabIndex={tab} disabled={state === "saving"} className="btn-secondary" onClick={() => void answer(l.itemId, false)}>
                  {t("practice.palace.forgot")}
                </button>
              </div>
            )}
            {recall && (state === "saved" || state === "failed") && (
              <p role="status" className="pl-meaning">{t(state === "saved" ? "practice.palace.saved" : "practice.palace.failed")}</p>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h3">
          {here.title} <span className="text-meta text-muted">({room + 1}/{rooms.length})</span>
        </h2>
        <div className="flex gap-2">
          {([false, true] as const).map((r) => (
            <button key={String(r)} type="button" aria-pressed={recall === r} className={recall === r ? "btn-primary" : "btn-secondary"} onClick={() => mode(r)}>
              {t(r ? "practice.palace.recall" : "practice.palace.walk")}
            </button>
          ))}
        </div>
      </div>

      <div
        className="pl-stage"
        onPointerDown={(e) => (drag.current = e.clientX)}
        onPointerUp={(e) => {
          const moved = drag.current === null ? 0 : e.clientX - drag.current;
          drag.current = null;
          if (Math.abs(moved) > 60) setTurns((n) => n + (moved < 0 ? 1 : -1));
        }}
      >
        <div className="pl-room" style={{ "--pl-yaw": `${(turns - 1) * 90}deg` } as React.CSSProperties}>
          {WALLS.map((wall, w) => {
            const on = facing === w;
            const tab = on ? 0 : -1;
            return (
              <div key={wall} data-wall={wall} className={`pl-wall pl-${wall}`} aria-hidden={!on}>
                {wall === "door" ? (
                  <button type="button" tabIndex={tab} className="pl-doorway" onClick={() => walk((room + 1) % rooms.length)}>
                    {t(room + 1 < rooms.length ? "practice.palace.nextRoom" : "practice.palace.firstRoom")}
                  </button>
                ) : (
                  here.loci.filter((_, i) => i % 3 === w).map((l) => hung(l, tab))
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex justify-between gap-2">
        <button type="button" className="btn-secondary" onClick={() => setTurns((n) => n - 1)}>← {t("practice.palace.left")}</button>
        <button type="button" className="btn-secondary" onClick={() => setTurns((n) => n + 1)}>{t("practice.palace.right")} →</button>
      </div>
    </div>
  );
}
