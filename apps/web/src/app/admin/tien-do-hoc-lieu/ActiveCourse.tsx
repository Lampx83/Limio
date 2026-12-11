import { chooseActiveCourse } from "./actions";
import type { CourseSummary } from "./loadMaterials";

const hasMachine = (c: CourseSummary) => Boolean(c.profile.machines) || Boolean(c.machineAt);

/** Chỗ admin chọn giáo trình cho máy làm. */
export function ActiveCourse({ courses, active }: { courses: CourseSummary[]; active: string }) {
  const current = courses.find((c) => c.key === active);
  return (
    <form action={chooseActiveCourse} className="rounded-lg border-2 border-emerald-600 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="may-lam" className="font-semibold">
          Máy đang làm giáo trình
        </label>
        <select key={active} id="may-lam" name="khoa" defaultValue={current ? active : ""} required className="select w-auto">
          {!current && <option value="">Một khoá đang tạo trên web</option>}
          {courses.map((c) => (
            <option key={c.key} value={c.key}>
              {c.title}
              {hasMachine(c) ? "" : " (chưa có máy tự làm)"}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary btn-sm">
          Lưu
        </button>
        <a href="?xem=chon" className="link ml-auto font-semibold">
          Chọn việc cho máy (bảng tích)
        </a>
      </div>
      <p className="mt-1 text-caption">
        Mỗi lúc chỉ làm một giáo trình, máy của giáo trình khác tạm nghỉ. Khi đổi, việc đang dở được làm nốt, phần đã làm giữ nguyên.
      </p>
      {current && !hasMachine(current) && (
        <p className="banner-warning mt-2 text-sm">{current.title} chưa có máy tự làm, nên lúc này không có gì được sinh thêm.</p>
      )}
    </form>
  );
}
