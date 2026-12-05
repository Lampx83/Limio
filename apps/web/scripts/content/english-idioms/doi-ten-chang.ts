/**
 * Bỏ chữ «chặng» khỏi khoá English Idioms (thầy, 04/12/2026): tên module chỉ còn chủ đề, «Ôn tập chặng N» → «Ôn tập N»,
 * chỗ khác đổi thành «phần». Chạy trong container idiom-attach:
 *
 *   npx tsx scripts/content/english-idioms/doi-ten-chang.ts --backup <thư mục> [--dry-run]
 *
 * Đi qua core-lms nên nhãn kỹ năng tự sinh đổi tên theo bài. Chạy lại được (hết chữ «chặng» thì không sửa gì).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem, updateCourse, updateLesson, updateModule, updateQuiz } from "@feedbackme/core-lms";

const HAS = /chặng/i;
const reword = (s: string) =>
  s.replace(/Ôn tập chặng (\d+)/g, "Ôn tập $1").replace(/Ôn tập chặng/g, "Ôn tập").replace(/chặng/g, "phần").replace(/Chặng/g, "Phần");

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const backupDir = process.argv[process.argv.indexOf("--backup") + 1];
  if (!process.argv.includes("--backup") || !backupDir) throw new Error("thiếu --backup <thư mục>");
  const course = await prisma.course.findUniqueOrThrow({ where: { slug: "english-idioms" }, select: { id: true, description: true } });
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  const inCourse = { module: { courseId: course.id } };
  const modules = (await prisma.module.findMany({ where: { courseId: course.id }, select: { id: true, title: true } })).filter((m) => HAS.test(m.title));
  const lessons = (await prisma.lesson.findMany({ where: inCourse, select: { id: true, title: true, description: true } })).filter((l) => HAS.test(`${l.title} ${l.description ?? ""}`));
  const items = (await prisma.contentItem.findMany({ where: { lesson: inCourse, type: "richtext" }, select: { id: true, payload: true } })).filter((i) => HAS.test((i.payload as { html?: string }).html ?? ""));
  const quizzes = (await prisma.quiz.findMany({ where: { courseId: course.id }, select: { id: true, title: true } })).filter((q) => HAS.test(q.title));

  mkdirSync(backupDir, { recursive: true });
  const backup = join(backupDir, `doi-ten-chang-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify({ course, modules, lessons, items, quizzes }, null, 1));
  console.log(`${dryRun ? "(dry-run) " : ""}module ${modules.length}, bài ${lessons.length}, khối chữ ${items.length}, bài tập ${quizzes.length} — bản cũ: ${backup}`);
  for (const m of modules.slice(0, 3)) console.log(`  ${m.title} → ${reword(m.title.replace(/^Chặng \d+ · /, ""))}`);
  for (const l of lessons.slice(0, 3)) console.log(`  ${l.title} → ${reword(l.title)} | ${reword(l.description ?? "")}`);
  console.log(`  mô tả khoá: ${reword(course.description ?? "")}`);
  if (dryRun) return;

  for (const m of modules) await updateModule(owner.userId, m.id, { title: reword(m.title.replace(/^Chặng \d+ · /, "")) });
  for (const l of lessons) await updateLesson(owner.userId, l.id, { title: reword(l.title), ...(l.description ? { description: reword(l.description) } : {}) });
  for (const i of items) {
    const payload = i.payload as { html: string };
    await updateContentItem(owner.userId, i.id, { payload: { ...payload, html: reword(payload.html) } });
  }
  for (const q of quizzes) await updateQuiz(owner.userId, q.id, { title: reword(q.title) });
  if (HAS.test(course.description ?? "")) await updateCourse(owner.userId, course.id, { description: reword(course.description!) });
  console.log("xong");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
