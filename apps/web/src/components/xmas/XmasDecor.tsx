"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isFestivePath } from "@/lib/season";
import { useSnowOn } from "./snowPref";

/** Tuyết ngừng rơi sau từng này, để trang không phải vẽ lại mãi. Bấm cây thông hai lần thì rơi lại. */
const SNOW_MS = 15_000;
const MOBILE_SNOW_MS = 7_000;

/**
 * Tuyết rơi, kiêm dấu hiệu `data-xmas-festive` để app/xmas.css phủ tuyết lên thanh đầu trang và đổi bảng màu. Đặt TRƯỚC AppHeader trong cùng khối dính, để menu thả xuống của thanh đầu
 * trang luôn nằm trên tuyết.
 */
export default function XmasDecor() {
  const pathname = usePathname() ?? "";
  const snowOn = useSnowOn();
  if (!isFestivePath(pathname)) return null;
  return (
    <div aria-hidden data-xmas-festive className="pointer-events-none">
      {snowOn && <Snowfall />}
    </div>
  );
}

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; spin: number; crystal: boolean };

function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    let raf = 0;
    let last = 0;
    let elapsed = 0;

    const spawn = (y: number): Flake => {
      const r = 1.5 + Math.random() * 3.5;
      return {
        x: Math.random() * w,
        y,
        r,
        vy: 18 + r * 9,
        sway: 8 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.8,
        crystal: r > 3.6,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(80, Math.round(w / 18));
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(spawn(Math.random() * h));
    };

    const draw = (f: Flake, time: number) => {
      const x = f.x + Math.sin(time * 0.6 + f.phase) * f.sway;
      if (!f.crystal) {
        // Nền trang trắng: bông tuyết cần viền xanh nhạt mới nhìn ra.
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(147,190,226,0.6)";
        ctx.stroke();
        return;
      }
      const R = f.r * 1.7;
      ctx.save();
      ctx.translate(x, f.y);
      ctx.rotate(f.phase + time * f.spin);
      ctx.strokeStyle = "rgba(125,176,219,0.6)";
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const at = (d: number, off = 0) => [Math.cos(a + off) * d, Math.sin(a + off) * d] as const;
        ctx.moveTo(0, 0);
        ctx.lineTo(...at(R));
        ctx.moveTo(...at(R * 0.55));
        ctx.lineTo(...at(R * 0.85, 0.35));
        ctx.moveTo(...at(R * 0.55));
        ctx.lineTo(...at(R * 0.85, -0.35));
      }
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      // Tab vừa hiện lại thì khung đầu cách rất xa: chặn ở 50 ms để tuyết không nhảy.
      const dt = Math.min(now - (last || now), 50);
      last = now;
      elapsed += dt;
      const stopping = elapsed > (w < 640 ? MOBILE_SNOW_MS : SNOW_MS);
      ctx.clearRect(0, 0, w, h);
      flakes = flakes.filter((f) => {
        f.y += (f.vy * dt) / 1000;
        if (f.y > h + 12) {
          if (stopping) return false;
          Object.assign(f, spawn(-12));
        }
        draw(f, elapsed / 1000);
        return true;
      });
      if (flakes.length > 0) raf = requestAnimationFrame(tick);
      else canvas.style.display = "none";
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} data-xmas-snow className="fixed inset-0 h-full w-full" />;
}
