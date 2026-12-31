import "./workshopSkin.css";
import { weekNumber, type WeekGaugeData } from "@/lib/courseSkin";

/** Đồng hồ vòng tua của khoá ô tô: mỗi vạch là một tuần, vạch cuối đỏ là tuần thi (docs/tieu-chi/giao-dien-khoa-xuong-o-to.md, AC3). */
const START = 150, SWEEP = 240, C = 200;
const pt = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`;
};

export function WeekGauge({ data, weekLabel, lessonsLabel, className = "" }: { data: WeekGaugeData; weekLabel: string; lessonsLabel: string; className?: string }) {
  const { weeks, week } = data;
  const value = Math.min(weeks, Math.max(0, data.value));
  const deg = (v: number) => START + (v * SWEEP) / weeks;
  const arc = (r: number, a: number, b: number) => `M${pt(r, deg(a))}A${r} ${r} 0 ${deg(b) - deg(a) > 180 ? 1 : 0} 1 ${pt(r, deg(b))}`;
  return (
    <svg viewBox="0 0 400 335" role="img" aria-label={`${weekLabel}. ${lessonsLabel}`} className={`ws-gauge block w-full ${className}`} data-testid="week-gauge" data-value={value}>
      <path d={arc(172, 0, weeks - 1)} className="ws-track" />
      <path d={arc(172, weeks - 1, weeks)} className="ws-red" />
      {value > 0 && <path d={arc(172, 0, value)} className="ws-done" />}
      {Array.from({ length: weeks * 5 + 1 }, (_, i) => (
        <path key={i} d={`M${pt(162, deg(i / 5))}L${pt(i % 5 ? 152 : 140, deg(i / 5))}`} className={`${i % 5 ? "ws-tick" : "ws-tick ws-major"}${i >= (weeks - 1) * 5 ? " ws-tick-red" : ""}`} />
      ))}
      {Array.from({ length: weeks }, (_, i) => {
        const [x, y] = pt(114, deg(i + 1)).split(" ");
        return (
          <text key={i} x={x} y={Number(y) + 11} textAnchor="middle" className={`ws-num${i + 1 === week ? " ws-now" : i + 1 === weeks ? " ws-last" : ""}`}>
            {i + 1}
          </text>
        );
      })}
      <g className="ws-needle" style={{ ["--deg" as string]: `${deg(value)}deg` }}>
        <path d="M172 193L290 198.5v3L172 207z" />
      </g>
      <circle cx={C} cy={C} r="19" fill="#E9EDF0" />
      <circle cx={C} cy={C} r="8" fill="#23292F" />
      <text x={C} y="290" textAnchor="middle" className="ws-week">{weekLabel}</text>
      <text x={C} y="318" textAnchor="middle" className="ws-sub">{lessonsLabel}</text>
    </svg>
  );
}

const ICONS: Record<number, React.ReactNode> = {
  1: <><path d="M7 31v-7l5-9h17l7 9h5v7h-4M17 31h13M12 24h23M22 15v9" /><circle cx="13" cy="32" r="4" /><circle cx="34" cy="32" r="4" /></>,
  2: <path d="M8 40V18L20 8h16v32zM8 22h28M20 8l-5 14M29 27h4" />,
  3: <><circle cx="24" cy="24" r="16" /><circle cx="24" cy="24" r="4.5" /><path d="M8.5 21h11M28.5 21h11M24 28.5V40" /></>,
  4: <path d="M20 5h8v8h-8zM17 13h14v9H17zM20 22h8v11h-8zM20 26h8M20 29.5h8M24 33v5M24 43h7v-7" />,
  5: <path d="M6 17h36v14H6zM12 17v6M18 17v9M24 17v6M30 17v9M36 17v6" />,
  6: <path d="M20 8h8l8 29H12zM7 40h34M17.5 18h13M15 28h18" />,
  7: <path d="M17 6v9M31 6v9M12 15h24v8c0 7-5 11-12 11s-12-4-12-11zM24 34v9" />,
  8: <path d="M12 43V7M12 9h26v18H12M21 9v18M30 9v18M12 18h26" />,
};

/** Biểu tượng của tuần theo tên chương ("Tuần 4: …"); không có thì không dựng gì. Trang trí nên ẩn với trình đọc màn hình. */
export function WeekIcon({ title, className = "h-8 w-8" }: { title: string; className?: string }) {
  const icon = ICONS[weekNumber(title) ?? 0];
  if (!icon) return null;
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={`ws-icon shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round">
      {icon}
    </svg>
  );
}
