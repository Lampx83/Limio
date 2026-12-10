/**
 * Mở Book 34 và 35 cho người học: chuyển Lesson 166 từ Book 33 sang đầu Book 34, rồi bỏ ẩn hai Book.
 *   tsx mo-book34.ts <state-b34.json> [--dry-run]
 *   tsx mo-book34.ts <state-b34.json> --undo          # ẩn lại hai Book, trả Lesson 166 về chỗ cũ
 * state-b34.json do apply-syllabus.ts ghi; chỗ cũ của Lesson 166 được lưu thêm vào đó (khoá "open").
 */
import { readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";
import { moveLessonToModule, updateLesson, updateModule } from "@feedbackme/core-lms";

type State = { modules: Record<string, string>; open?: { lessonId: string; moduleId: string; orderIndex: number } };

async function main() {
  const file = process.argv[2]!;
  const dry = process.argv.includes("--dry-run");
  const state: State = JSON.parse(readFileSync(file, "utf8"));
  const [book34, book35] = [state.modules["0"]!, state.modules["1"]!];
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;

  if (process.argv.includes("--undo")) {
    if (!state.open) throw new Error("chưa mở lần nào");
    for (const id of [book34, book35]) await updateModule(owner, id, { isHidden: true });
    await moveLessonToModule(owner, state.open.lessonId, state.open.moduleId);
    await updateLesson(owner, state.open.lessonId, { orderIndex: state.open.orderIndex });
    return console.log("đã ẩn lại Book 34–35, Lesson 166 về Book 33");
  }

  const found = await prisma.lesson.findMany({
    where: { title: { startsWith: "Lesson 166 ·" }, isHidden: false, module: { courseId: course.id, OR: [{ isHidden: false }, { id: book34 }] } },
    select: { id: true, title: true, moduleId: true, orderIndex: true, module: { select: { title: true } } },
  });
  if (found.length !== 1) throw new Error(`cần đúng 1 Lesson 166 đang hiện, thấy ${found.length}`);
  const lesson = found[0]!;
  console.log(`${lesson.title}: ${lesson.module.title} → Book 34; mở Book 34, Book 35`);
  if (dry) return console.log("(dry-run) không ghi gì");
  if (lesson.moduleId !== book34) {
    state.open ??= { lessonId: lesson.id, moduleId: lesson.moduleId, orderIndex: lesson.orderIndex };
    writeFileSync(file, JSON.stringify(state, null, 1));
    await moveLessonToModule(owner, lesson.id, book34);
    await updateLesson(owner, lesson.id, { orderIndex: 0 });
  }
  for (const id of [book34, book35]) await updateModule(owner, id, { isHidden: false });
  console.log("xong: Book 34, Book 35 đã mở");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
