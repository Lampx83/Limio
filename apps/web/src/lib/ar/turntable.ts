/** Bộ xem 360° (docs/tieu-chi/ar-sach.md): nhân vật quay quanh trục đứng, dựng sẵn thành các khung hình đều góc. Hàm thuần. */

/** Địa chỉ các khung hình: `<base>/00.webp`, `<base>/01.webp`, … */
export function frameUrls(base: string, count: number, ext = "webp"): string[] {
  return Array.from({ length: count }, (_, i) => `${base}/${String(i).padStart(2, "0")}.${ext}`);
}

/** Khung hình sau khi kéo ngang `dx` điểm ảnh: kéo đủ `pxPerTurn` thì quay đúng một vòng, kéo sang phải thì quay sang phải. */
export function frameAfterDrag(start: number, dx: number, frames: number, pxPerTurn: number): number {
  if (frames <= 0) return 0;
  const moved = Math.round((dx / pxPerTurn) * frames);
  return (((start - moved) % frames) + frames) % frames;
}

/** Khung kế tiếp theo chiều quay `step` (+1 hoặc -1), vòng lại ở hai đầu. */
export const stepFrame = (frame: number, step: number, frames: number): number => (frames <= 0 ? 0 : (((frame + step) % frames) + frames) % frames);
