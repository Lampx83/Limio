/** Cây thông phủ tuyết, treo đèn. Thuần SVG, dùng được ở server lẫn client. */
export default function XmasTree({ className = "", lights = true }: { className?: string; lights?: boolean }) {
  return (
    <svg viewBox="0 0 64 84" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="28" y="70" width="8" height="12" rx="1.5" fill="#7C4A21" />
      {/* Ba tầng lá, tầng dưới vẽ trước */}
      <path d="M32 36 L58 70 Q59.5 73 56 73 H8 Q4.5 73 6 70 Z" fill="#3F6212" />
      <path d="M32 22 L52 51 Q53.5 54 50 54 H14 Q10.5 54 12 51 Z" fill="#4D7C0F" />
      <path d="M32 8 L46 32 Q47.5 35 44 35 H20 Q16.5 35 18 32 Z" fill="#65A30D" />
      {/* Tuyết đọng ở mép từng tầng */}
      <g fill="#FFFFFF" stroke="#D6E6F4" strokeWidth="0.6">
        <path d="M18 32 Q16.5 35 20 35 H44 Q47.5 35 46 32 L43.7 28 Q41 32.5 37.5 29.5 Q34 34 30 30 Q26 33.5 23.8 29.5 Q21.5 31.5 20.3 28 Z" />
        <path d="M12 51 Q10.5 54 14 54 H50 Q53.5 54 52 51 L49 46.6 Q46 51.5 41.5 48 Q37 53 32 48.5 Q27 53 22.5 48 Q18 51.5 15 46.6 Z" />
        <path d="M6 70 Q4.5 73 8 73 H56 Q59.5 73 58 70 L54.5 65.4 Q50.5 70.5 45 66.5 Q39 72 32 67 Q25 72 19 66.5 Q13.5 70.5 9.5 65.4 Z" />
      </g>
      {lights && (
        <g>
          <circle className="xmas-light" cx="31" cy="24" r="2" fill="#EC4899" />
          <circle className="xmas-light" cx="24" cy="42" r="2.2" fill="#FBBF24" />
          <circle className="xmas-light" cx="38" cy="43" r="2.2" fill="#EF4444" />
          <circle className="xmas-light" cx="20" cy="61" r="2.4" fill="#EF4444" />
          <circle className="xmas-light" cx="33" cy="60" r="2.4" fill="#38BDF8" />
          <circle className="xmas-light" cx="45" cy="61" r="2.4" fill="#FBBF24" />
        </g>
      )}
      <path
        d="M32 1 L34.3 6.2 L40 6.8 L35.7 10.6 L37 16.2 L32 13.3 L27 16.2 L28.3 10.6 L24 6.8 L29.7 6.2 Z"
        fill="#FBBF24"
        stroke="#F59E0B"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
