/**
 * Điểm bài thi trên giao diện: tối đa 2 chữ số thập phân, không giữ số 0 thừa (6.800000000000001 → "6.8", 10 → "10").
 * Dùng dấu chấm như các cột điểm và phần trăm đang có ở bảng kết quả.
 */
export function formatScore(n: number): string {
  return String(Math.round(n * 100) / 100);
}
