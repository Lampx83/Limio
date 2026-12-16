/**
 * Mở (hoặc ẩn lại) các Book vừa nhập bằng apply-syllabus.ts, theo tệp trạng thái của lần nhập đó.
 *   tsx mo-book.ts <state.json> [--dry-run]
 *   tsx mo-book.ts <state.json> --undo      # ẩn lại
 */
import { readFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { updateModule } from "@feedbackme/core-lms";

async function main() {
  const state = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { modules: Record<string, string> };
  const hidden = process.argv.includes("--undo");
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;
  for (const id of Object.values(state.modules)) {
    const found = await prisma.module.findFirstOrThrow({ where: { id, courseId: course.id }, select: { title: true, isHidden: true, _count: { select: { lessons: true } } } });
    console.log(`${found.title}: ${found._count.lessons} bài, ${found.isHidden ? "đang ẩn" : "đang hiện"} → ${hidden ? "ẩn" : "mở"}`);
    if (!process.argv.includes("--dry-run")) await updateModule(owner, id, { isHidden: hidden });
  }
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
