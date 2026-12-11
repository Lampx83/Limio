import { chooseActiveCourse } from "./actions";

/** Nút «Chạy» ở mọi chỗ báo một giáo trình đang tạm nghỉ: giao máy cho giáo trình đó, giáo trình đang làm sẽ tạm nghỉ. */
export function RunButton({ course, title, action }: { course: string; title: string; action?: () => Promise<void> }) {
  return (
    <form action={action ?? chooseActiveCourse} className="inline">
      {!action && <input type="hidden" name="khoa" value={course} />}
      <button type="submit" className="btn btn-primary btn-sm" title={`Giao máy cho ${title}: giáo trình đang làm sẽ tạm nghỉ`}>
        Chạy
      </button>
    </form>
  );
}
