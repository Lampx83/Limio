/**
 * Limio brand SVG icons.
 *
 * - LimeSliceIcon: circular cross-section of a lime — outer green rind, pale
 *   pulp, 8 wedge dividers, small dark seeds. Logo identity.
 * - WatermelonSliceIcon: wedge slice — green rind, white inner rind, pink
 *   flesh, black seeds. Decoration / accent.
 * - LimioLearningLogo: full lockup (lime slice + "Limio Learning" wordmark)
 *   for the platform's own sub-brand, distinct from a single "Limio" mark.
 *
 * Colors hard-coded to brand tokens (lime + pink) so the icons read as Limio
 * regardless of surrounding context. Pass `className` for sizing.
 */

export function LimeSliceIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      overflow="visible"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Outer rind */}
      <circle cx="16" cy="16" r="15" fill="#3F6212" />
      <circle cx="16" cy="16" r="14" fill="#65A30D" />
      {/* Pulp */}
      <circle cx="16" cy="16" r="12" fill="#ECFCCB" />
      {/* Wedge dividers (8 sectors) */}
      <g stroke="#84CC16" strokeWidth="1.4" strokeLinecap="round">
        <line x1="16" y1="4.5" x2="16" y2="27.5" />
        <line x1="4.5" y1="16" x2="27.5" y2="16" />
        <line x1="7.9" y1="7.9" x2="24.1" y2="24.1" />
        <line x1="24.1" y1="7.9" x2="7.9" y2="24.1" />
      </g>
      {/* Pulp blobs (subtle) */}
      <g fill="#D9F99D" opacity="0.6">
        <ellipse cx="16" cy="10.5" rx="2" ry="1" />
        <ellipse cx="16" cy="21.5" rx="2" ry="1" />
        <ellipse cx="10.5" cy="16" rx="1" ry="2" />
        <ellipse cx="21.5" cy="16" rx="1" ry="2" />
      </g>
      {/* Center pith */}
      <circle cx="16" cy="16" r="1.6" fill="#84CC16" />
      {/* A couple of seeds */}
      <ellipse cx="13" cy="13" rx="0.6" ry="1" fill="#365314" />
      <ellipse cx="19" cy="19" rx="0.6" ry="1" fill="#365314" />
      <SantaHat />
    </svg>
  );
}

/** Mũ ông già Noel nhô lên khỏi khung của quả chanh; chỉ hiện trong giao diện Giáng sinh (app/xmas.css). */
function SantaHat() {
  return (
    <g className="xmas-hat" transform="rotate(-12 16 16)">
      <path
        d="M6.5 6 C7.5 -2 13 -7.6 18.5 -7.2 C24.5 -6.8 28.4 -3.6 29.4 0.6 C27.6 -0.8 25.8 -1.2 24.2 -0.8 C25.2 1.4 25.6 3.6 25.6 6 Z"
        fill="#DC2626"
      />
      <path d="M24.2 -0.8 C22.8 -2.6 21 -3.6 19 -3.8" fill="none" stroke="#991B1B" strokeWidth="0.8" strokeLinecap="round" />
      <rect x="4.2" y="3.4" width="23.6" height="5.4" rx="2.7" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.6" />
      <circle cx="29.6" cy="1.6" r="2.7" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.6" />
    </g>
  );
}

export function WatermelonSliceIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Outer green rind (dark) */}
      <path d="M 2 50 A 30 30 0 0 1 62 50 L 60 50 A 28 28 0 0 0 4 50 Z" fill="#3F6212" />
      <path d="M 4 50 A 28 28 0 0 1 60 50 L 58 50 A 26 26 0 0 0 6 50 Z" fill="#65A30D" />
      {/* White inner rind layer */}
      <path d="M 6 50 A 26 26 0 0 1 58 50 L 55 50 A 23 23 0 0 0 9 50 Z" fill="#F7FEE7" />
      {/* Pink flesh */}
      <path d="M 9 50 A 23 23 0 0 1 55 50 Z" fill="#EC4899" />
      {/* Subtle pink lighter highlight */}
      <path d="M 14 47 A 18 18 0 0 1 50 47 L 48 49 A 16 16 0 0 0 16 49 Z" fill="#F472B6" opacity="0.6" />
      {/* Seeds */}
      <g fill="#0F172A">
        <ellipse cx="20" cy="42" rx="1.2" ry="2" transform="rotate(-15 20 42)" />
        <ellipse cx="32" cy="40" rx="1.2" ry="2" />
        <ellipse cx="44" cy="42" rx="1.2" ry="2" transform="rotate(15 44 42)" />
        <ellipse cx="26" cy="46" rx="1.2" ry="2" transform="rotate(-8 26 46)" />
        <ellipse cx="38" cy="46" rx="1.2" ry="2" transform="rotate(8 38 46)" />
        <ellipse cx="32" cy="48" rx="1.2" ry="2" />
      </g>
    </svg>
  );
}

/**
 * Composite "Limio mark" — lime slice with optional watermelon companion.
 * Use this where you want stronger fruit identity than just the lime slice.
 */
export function LimioMark({ size = 32 }: { size?: number }) {
  return (
    <span
      className="relative inline-block"
      style={{ width: size, height: size }}
    >
      <LimeSliceIcon className="absolute inset-0 h-full w-full drop-shadow-sm" />
    </span>
  );
}

/**
 * "Limio Learning" lockup — lime slice + wordmark, "io" hồng đặc (text-pink-500,
 * khớp AppHeader) + "Learning" nhỏ cùng lề trái bên dưới. Dùng khi cần thể
 * hiện "Limio Learning" như một đơn vị cấp riêng (khác brand "Limio" đơn lẻ) —
 * ví dụ chứng nhận của khoá không thuộc Organization nào (xem
 * packages/core-lms/src/certification/index.ts, issuerName fallback).
 */
export function LimioLearningLogo({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 280 92"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Limio Learning"
    >
      <g transform="translate(0,8) scale(2.4)">
        <circle cx="16" cy="16" r="15" fill="#3F6212" />
        <circle cx="16" cy="16" r="14" fill="#65A30D" />
        <circle cx="16" cy="16" r="12" fill="#ECFCCB" />
        <g stroke="#84CC16" strokeWidth="1.4" strokeLinecap="round">
          <line x1="16" y1="4.5" x2="16" y2="27.5" />
          <line x1="4.5" y1="16" x2="27.5" y2="16" />
          <line x1="7.9" y1="7.9" x2="24.1" y2="24.1" />
          <line x1="24.1" y1="7.9" x2="7.9" y2="24.1" />
        </g>
        <g fill="#D9F99D" opacity="0.6">
          <ellipse cx="16" cy="10.5" rx="2" ry="1" />
          <ellipse cx="16" cy="21.5" rx="2" ry="1" />
          <ellipse cx="10.5" cy="16" rx="1" ry="2" />
          <ellipse cx="21.5" cy="16" rx="1" ry="2" />
        </g>
        <circle cx="16" cy="16" r="1.6" fill="#84CC16" />
        <ellipse cx="13" cy="13" rx="0.6" ry="1" fill="#365314" />
        <ellipse cx="19" cy="19" rx="0.6" ry="1" fill="#365314" />
      </g>
      <line x1="100" y1="17" x2="100" y2="76" stroke="#d1d5db" strokeWidth="1.5" />
      <text x="122" y="45" fontSize="50" fontWeight="700">
        <tspan fill="#1f2937">Lim</tspan>
        <tspan fill="#ec4899">io</tspan>
      </text>
      <text x="122" y="78" fontSize="22" fontWeight="400" fill="#6b7280" letterSpacing="3">
        Learning
      </text>
    </svg>
  );
}
