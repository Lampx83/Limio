import type { CourseSummary } from "./loadMaterials";

const hasMachine = (c: CourseSummary) => Boolean(c.profile.machines) || Boolean(c.machineAt);

/** Một dòng dưới các thẻ giáo trình; chỉ nói thêm khi giáo trình đang làm không có máy tự làm, hoặc là khoá đang tạo trên web. */
export function ActiveNote({ courses, active }: { courses: CourseSummary[]; active: string }) {
  const current = courses.find((c) => c.key === active);
  return (
    <div className="space-y-2">
      <p className="text-caption">Mỗi lúc máy chỉ làm một giáo trình. Bấm Chạy để đổi: việc đang dở được làm nốt, phần đã làm giữ nguyên.</p>
      {!current && <p className="text-caption">Máy đang làm một khoá tạo trên web (mở ở tab Khoá học).</p>}
      {current && !hasMachine(current) && <p className="banner-warning text-sm">{current.title} chưa có máy tự làm, nên lúc này không có gì được sinh thêm.</p>}
    </div>
  );
}
