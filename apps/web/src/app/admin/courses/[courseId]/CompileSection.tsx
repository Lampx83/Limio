import { getActiveCourses, getTicked } from "@/lib/activeCourse";
import { lessonPercent } from "@/lib/coursePercent";
import { profileForCourse } from "@/lib/courseProfiles";
import { loadProjects } from "../../tien-do-hoc-lieu/Pipeline";
import { loadFlows, loadLessonRows, loadProfiles, summarizeCourses } from "../../tien-do-hoc-lieu/loadMaterials";
import { CompileConfig } from "./CompileConfig";

/** Nạp số liệu cho phần «Biên soạn» của một khoá. Khoá nào cũng có, khác nhau chỉ ở giáo trình và tên gọi. */
export async function CompileSection({ slug, title }: { slug: string; title: string }) {
  const profile = profileForCourse(await loadProfiles(), { slug, title });
  const [projects, active, ticked, rows, flows] = await Promise.all([
    loadProjects(),
    getActiveCourses(),
    getTicked(profile.key),
    loadLessonRows([profile]),
    loadFlows([profile]),
  ]);
  const summary = summarizeCourses([profile], rows, flows, projects, Date.now())[0]!;
  const percent = profile.book?.in === "module" ? summary.overall.pct : lessonPercent(rows.filter((r) => r.courseSlug === slug));
  return <CompileConfig summary={summary} running={active.includes(profile.key)} ticked={ticked} percent={percent} />;
}
