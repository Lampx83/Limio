import type { ListeningStudentLesson } from "@feedbackme/core-lms";

/** Một điểm trên biểu đồ tiến bộ luyện nghe. `percent` null: bài chưa có kết quả tính được. */
export interface ProgressPoint { id: string; number: number; title: string; percent: number | null; correct: number; total: number; done: boolean }

export function progressPoints(lessons: Array<Pick<ListeningStudentLesson, "contentItemId" | "title" | "cell">>): ProgressPoint[] {
  return lessons.map((l, i) => {
    const { correct, total } = l.cell.first;
    return { id: l.contentItemId, number: i + 1, title: l.title, percent: total > 0 ? Math.round((correct / total) * 100) : null, correct, total, done: l.cell.state === "done" };
  });
}

/** Các đoạn liền nhau (từ 2 điểm) để nối; bài chưa có kết quả ngắt đường. */
export function chartSegments(points: ProgressPoint[]): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i <= points.length; i++) {
    if (i < points.length && points[i]!.percent !== null) run.push(i);
    else {
      if (run.length > 1) out.push(run);
      run = [];
    }
  }
  return out;
}
