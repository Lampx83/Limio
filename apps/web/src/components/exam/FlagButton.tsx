"use client";

/** Nút ★ đánh dấu một câu để xem lại. Chỉ ở trình duyệt (docs/superpowers/specs/2026-11-30-khung-phong-thi-thu-design.md AC3). */
export default function FlagButton({ n, flagged, onToggle }: { n: number; flagged: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={flagged}
      aria-label={flagged ? `Bỏ đánh dấu câu ${n}` : `Đánh dấu câu ${n}`}
      title={flagged ? "Bỏ đánh dấu" : "Đánh dấu để xem lại"}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xl leading-none transition-colors hover:bg-[rgb(var(--surface-muted))] ${
        flagged ? "text-amber-500" : "text-faint"
      }`}
    >
      {flagged ? "★" : "☆"}
    </button>
  );
}
