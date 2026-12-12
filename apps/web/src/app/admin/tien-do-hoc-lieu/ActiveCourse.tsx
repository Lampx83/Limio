import type { CourseSummary } from "./loadMaterials";

const hasMachine = (c: CourseSummary) => Boolean(c.profile.machines) || Boolean(c.machineAt);

/** Một dòng dưới các thẻ giáo trình; nói thêm khi giáo trình đang chạy không có máy tự làm, hoặc có khoá tạo trên web đang chạy. */
export function ActiveNote({ courses, active }: { courses: CourseSummary[]; active: string[] }) {
  const known = new Set(courses.map((c) => c.key));
  const running = courses.filter((c) => active.includes(c.key));
  const idle = running.filter((c) => !hasMachine(c));
  return (
    <div className="space-y-2">
      <p className="text-caption">Chạy được nhiều giáo trình cùng lúc, bấm Chạy hoặc Tạm nghỉ từng giáo trình. Tạm nghỉ thì việc đang dở được làm nốt, phần đã làm giữ nguyên.</p>
      {!active.length && <p className="banner-info text-sm">Chưa giáo trình nào chạy: máy không nhận việc mới.</p>}
      {active.some((k) => !known.has(k)) && <p className="text-caption">Có khoá tạo trên web đang chạy (mở ở tab Khoá học).</p>}
      {idle.map((c) => (
        <p key={c.key} className="banner-warning text-sm">
          {c.title} chưa có máy tự làm, nên lúc này không có gì được sinh thêm.
        </p>
      ))}
    </div>
  );
}
