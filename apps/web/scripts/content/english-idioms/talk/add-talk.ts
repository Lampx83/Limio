/**
 * Thêm bài luyện «Thử nói với bạn ảo» (nhân vật nhà Rosie) vào cuối một bài English Idioms. Chạy trong container có mã
 * dự án và DB (idiom-video-en):
 *
 *   npx tsx scripts/content/english-idioms/talk/add-talk.ts --lesson 601 [--dry-run | --hide | --show]
 *
 * Nội dung ở talk.json. Chạy lại không thêm lần hai (đã có khối cùng tiêu đề thì thôi). Khối là phần luyện thêm: luôn đánh dấu
 * «không bắt buộc» để người học bỏ qua vẫn xong bài (và không bị buộc tốn token AI).
 */
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { importPractice } from "../../../../../../packages/core-lms/scripts/import-course";
import { PracticeSpec, practiceProblems } from "../../../../../../packages/core-lms/scripts/practice-spec";
import talk from "./talk.json";

async function main() {
  const code = process.argv[process.argv.indexOf("--lesson") + 1] as keyof typeof talk;
  const entry = talk[code];
  if (!entry) throw new Error(`chưa có bài luyện nói cho mã ${code}; có: ${Object.keys(talk).join(", ")}`);
  const spec = PracticeSpec.parse(entry.practice);
  const problems = practiceProblems(spec, code);
  if (problems.length) throw new Error(problems.join("\n"));

  const lesson = await prisma.lesson.findUniqueOrThrow({
    where: { id: entry.lessonId },
    select: {
      title: true,
      module: { select: { course: { select: { instructors: { select: { userId: true }, take: 1 } } } } },
    },
  });
  const blocks = await prisma.$queryRaw<{ id: string; type: string; title: string | null; orderIndex: number }[]>`
    SELECT id, type::text AS type, payload->>'title' AS title, "orderIndex" FROM "ContentItem" WHERE "lessonId" = ${entry.lessonId} ORDER BY "orderIndex"`;
  const actor = lesson.module.course.instructors[0]?.userId;
  if (!actor) throw new Error("khoá chưa có giảng viên để đứng tên khối mới");
  const payload = { title: spec.title, optional: true };
  const hide = process.argv.includes("--hide");
  const existing = blocks.find((b) => b.type === "exam_practice" && b.title === spec.title);
  if (existing) {
    if (!hide && !process.argv.includes("--show")) return console.log("đã có:", lesson.title, "→", spec.title);
    await updateContentItem(actor, existing.id, { payload, isHidden: hide });
    return console.log(hide ? "đã ẩn:" : "đã hiện:", lesson.title, "→", spec.title);
  }
  const orderIndex = (blocks.at(-1)?.orderIndex ?? -1) + 1;
  if (process.argv.includes("--dry-run")) return console.log("sẽ thêm:", lesson.title, "→", spec.title, "ở vị trí", orderIndex);
  await importPractice(actor, entry.lessonId, spec, orderIndex, ".");
  const added = await prisma.contentItem.findFirstOrThrow({ where: { lessonId: entry.lessonId, type: "exam_practice", orderIndex }, select: { id: true } });
  await updateContentItem(actor, added.id, { payload, isHidden: hide });
  console.log(hide ? "đã thêm (đang ẩn):" : "đã thêm:", lesson.title, "→", spec.title);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
