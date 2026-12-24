/**
 * Phần trăm hoàn thành, số nguyên. 0 chỉ khi chưa xong bài nào, 100 chỉ khi xong hết: khoá trên 200 bài mà làm tròn
 * thẳng thì xong 1 bài vẫn báo 0%, còn thiếu 1 bài đã báo 100% (và đủ ngưỡng nhận chứng chỉ).
 */
export function completionPct(done: number, total: number): number {
  if (total === 0 || done === 0) return 0;
  if (done >= total) return 100;
  return Math.min(99, Math.max(1, Math.round((done / total) * 100)));
}

/** Đã mở bài nào chưa. Không suy từ phần trăm: người đang học dở bài đầu tiên vẫn là 0%. */
export function hasStartedCourse(e: { completedLessons: number; lastLessonId: string | null }): boolean {
  return e.completedLessons > 0 || e.lastLessonId !== null;
}
