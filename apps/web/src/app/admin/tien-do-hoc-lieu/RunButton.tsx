import { setCourseRunningAction } from "./actions";

/**
 * Nút bật/tắt từng giáo trình, độc lập với các giáo trình khác (thầy Lâm 12/12/2026: làm song song nhiều giáo trình).
 * Đang tạm nghỉ thì là «Chạy»; đang chạy thì là «Tạm nghỉ» (việc đang dở được làm nốt, phần đã làm giữ nguyên).
 */
export function RunButton({ course, title, running = false, action }: { course: string; title: string; running?: boolean; action?: () => Promise<void> }) {
  return (
    <form action={action ?? setCourseRunningAction} className="inline">
      {!action && <input type="hidden" name="khoa" value={course} />}
      {!action && <input type="hidden" name="on" value={running ? "0" : "1"} />}
      <button
        type="submit"
        className={`btn ${running ? "btn-secondary" : "btn-primary"} btn-sm !px-2 !py-0.5 whitespace-nowrap`}
        title={running ? `Cho ${title} tạm nghỉ: việc đang dở được làm nốt, không nhận việc mới` : `Cho máy làm ${title}, cùng lúc với các giáo trình đang chạy`}
      >
        {running ? "Tạm nghỉ" : "Chạy"}
      </button>
    </form>
  );
}
