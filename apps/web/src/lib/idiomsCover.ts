/**
 * Bìa Book của khoá Idioms (kiểu A thầy chọn 06/12/2026): vải màu riêng từng Book, nền icon nét mờ xoay nhiều hướng,
 * nhãn giấy kem. Dùng chung cho sách lật (scripts/content/english-idioms/book/volume.ts) và trang giới thiệu khoá,
 * để bìa trên web và bìa trong sách là một.
 */
import COVER_ICONS from "../../scripts/content/english-idioms/book/cover-icons.json";

/** Sắc vải bìa, khớp .cloth1 … .cloth5 trong book.css: dk = vải, ti = chữ tên, sb = chữ phụ. Book thứ sáu trở đi quay vòng. */
export const COVER_CLOTH_TONES = [
  { dk: "#134a44", ti: "#0f5e57", sb: "#5b6b52" },
  { dk: "#1c2a5a", ti: "#1b2a6b", sb: "#5a6485" },
  { dk: "#6b3a1e", ti: "#7a3a22", sb: "#8a6a4a" },
  { dk: "#5a1a2b", ti: "#7b2b3a", sb: "#8d6168" },
  { dk: "#3d2a63", ti: "#47306f", sb: "#6f6389" },
] as const;

export const clothOf = (bookNumber: number) => COVER_CLOTH_TONES[(bookNumber - 1) % COVER_CLOTH_TONES.length]!;

/**
 * Nền bìa: icon nét có sẵn (Lucide, giấy phép ISC, xem cover-icons.json) lặp nhỏ, sát nhau, xoay nhiều hướng.
 * Vị trí và góc xoay lấy từ số Book nên dựng lại thì ra y hệt. `idp`: tiền tố mã symbol, khác nhau khi một trang có nhiều bìa.
 */
export function coverWall(volume: { number: number }, idp = "cv"): string {
  const names = Object.keys(COVER_ICONS) as (keyof typeof COVER_ICONS)[];
  let seed = Math.imul(volume.number, 2654435761) >>> 0;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const size = 11, gapX = 16, gapY = 14.5;
  const uses: string[] = [];
  for (let r = -1; r < 18; r++) {
    for (let c = -1; c < 14; c++) {
      const x = c * gapX + (r % 2 ? gapX / 2 : 0) + (rnd() * 2 - 1) - 2;
      const y = r * gapY + (rnd() * 2 - 1) - 2;
      const angle = Math.round(rnd() * 360);
      const k = c * 7 + r * 11 + (((r * c) % 5) + 5) % 5;
      const name = names[((k % names.length) + names.length) % names.length];
      uses.push(`<use href="#${idp}-${name}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size}" height="${size}" transform="rotate(${angle} ${(x + size / 2).toFixed(1)} ${(y + size / 2).toFixed(1)})"/>`);
    }
  }
  const symbols = names
    .map((n) => `<symbol id="${idp}-${n}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${COVER_ICONS[n]}</g></symbol>`)
    .join("");
  return `<svg class="cover-wall" viewBox="0 0 196.5 241" preserveAspectRatio="none" aria-hidden="true"><defs>${symbols}</defs>${uses.join("")}</svg>`;
}
