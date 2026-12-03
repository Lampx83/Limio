/**
 * Bỏ đuôi số lẻ của phép cộng dấu phẩy động (6.800000000000001 → 6.8) khi cộng điểm các câu.
 *
 * Giữ 6 chữ số thập phân: đủ để không đụng vào thang điểm lẻ thật (vd 0,125 điểm mỗi câu). Việc rút còn 2 chữ số để
 * hiển thị là của giao diện (`apps/web/src/lib/formatScore.ts`), không phải ở đây.
 */
export function cleanScore(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function cleanScoreOrNull(n: number | null | undefined): number | null {
  return n === null || n === undefined ? null : cleanScore(n);
}
