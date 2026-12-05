/**
 * Đăng bản tiếng Anh của khoá English Idioms, sửa tại chỗ (chạy trong container idiom-en trên server 224):
 *
 *   npx tsx scripts/content/english-idioms/auto/apply_auto.ts <changes.json> --backup <thư mục> --status <tệp> [--only <khoá đơn vị>] [--dry-run]
 *
 * changes.json do course.py dựng từ bản xuất vừa chụp. Mỗi đơn vị: soát giá trị đang chạy, lệch thì để lượt sau; sao lưu rồi mới ghi.
 * Giữ nguyên mọi id (câu hỏi, lựa chọn) nên lượt làm bài và tiến độ vẫn gắn đúng chỗ.
 * Hoàn tác một đơn vị: chạy lại với tệp sao lưu của nó và thêm --revert.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem, updateCourse, updateLesson, updateModule, updateQuestion, updateQuiz } from "@feedbackme/core-lms";
import { decide, type Change } from "./apply-plan";

type Unit = { key: string; name: string; changes: Change[]; ready: boolean; missing?: string[]; problem?: string };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

// chỉ chọn đúng cột cần: prod có kiểu mới hơn client trong image (xem memory prod-script-gotchas)
async function read(c: Change): Promise<string | null | undefined> {
  const where = { id: c.id }, select = { [c.field]: true } as never;
  if (c.table === "contentItem") {
    const row = await prisma.contentItem.findUnique({ where, select: { payload: true } });
    return (row?.payload as Record<string, string> | undefined)?.[c.field];
  }
  const model = { course: prisma.course, module: prisma.module, lesson: prisma.lesson, quiz: prisma.quiz, question: prisma.quizQuestion, option: prisma.questionOption, misconception: prisma.misconception }[c.table];
  const row = (await (model as unknown as { findUnique(a: unknown): Promise<Record<string, string> | null> }).findUnique({ where, select }));
  return row?.[c.field];
}

async function write(owner: string, c: Change): Promise<void> {
  const patch = { [c.field]: c.to };
  if (c.table === "contentItem") {
    const row = await prisma.contentItem.findUniqueOrThrow({ where: { id: c.id }, select: { payload: true } });
    const payload = row.payload as Record<string, unknown>;
    if (payload[c.field] !== c.from) throw new Error("khối vừa bị sửa nơi khác");
    await updateContentItem(owner, c.id, { payload: { ...payload, ...patch } });
  } else if (c.table === "course") await updateCourse(owner, c.id, patch);
  else if (c.table === "module") await updateModule(owner, c.id, patch);
  else if (c.table === "lesson") await updateLesson(owner, c.id, patch);
  else if (c.table === "quiz") await updateQuiz(owner, c.id, patch);
  else if (c.table === "question" && c.field !== "learningObjective") await updateQuestion(owner, c.id, patch);
  // UpdateQuestionInput không nhận learningObjective; nhãn lựa chọn sửa thẳng vì updateQuestion(options) xoá rồi tạo lại id
  else if (c.table === "question") await prisma.quizQuestion.update({ where: { id: c.id }, data: patch, select: { id: true } });
  else if (c.table === "option") await prisma.questionOption.update({ where: { id: c.id }, data: patch, select: { id: true } });
  else await prisma.misconception.update({ where: { id: c.id }, data: patch, select: { id: true } });
}

async function main() {
  const file = process.argv[2]!, backupDir = arg("backup"), statusFile = arg("status"), only = arg("only");
  if (!file || !backupDir) throw new Error("thiếu <changes.json> hoặc --backup");
  const dryRun = process.argv.includes("--dry-run"), revert = process.argv.includes("--revert");
  const input = JSON.parse(readFileSync(file, "utf8")) as Unit[] | Unit;
  let units = Array.isArray(input) ? input : [input];
  if (revert) units = units.map((u) => ({ ...u, ready: true, changes: u.changes.map((c) => ({ ...c, from: c.to, to: c.from })) }));
  if (only) units = units.filter((u) => u.key === only);
  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { course: { slug: "english-idioms" }, role: "owner" }, select: { userId: true } });
  mkdirSync(backupDir, { recursive: true });
  const count = { units: units.length, applied: 0, done: 0, stale: 0, waiting: 0, errors: [] as string[] };
  for (const unit of units) {
    if (!unit.ready) { count.waiting++; continue; }
    try {
      const live = new Map<Change, string | null | undefined>();
      for (const c of unit.changes) live.set(c, await read(c));
      const { action, todo } = decide(unit.changes, (c) => live.get(c));
      if (action !== "apply") { count[action]++; continue; }
      if (dryRun) { console.log(`(dry-run) ${unit.name}: ${todo.length} chỗ`); count.applied++; continue; }
      writeFileSync(join(backupDir, `${unit.key.replace(":", "-")}-${Date.now()}.json`), JSON.stringify({ ...unit, changes: todo }, null, 1));
      for (const c of todo) await write(owner.userId, c);
      count.applied++;
      console.log(`✔ ${unit.name}: ${todo.length} chỗ`);
    } catch (e) {
      const message = `${unit.name}: ${String((e as Error).message ?? e).slice(0, 300)}`;
      count.errors.push(message);
      console.log(`✘ ${message}`);
    }
  }
  console.log(`đơn vị ${count.units}: đăng ${count.applied}, chờ dịch ${count.waiting}, đổi giữa chừng ${count.stale}, sẵn rồi ${count.done}, lỗi ${count.errors.length}`);
  const blocked = units.filter((u) => !u.ready).map((u) => `${u.name}: ${u.problem || `còn ${u.missing?.length ?? 0} đoạn chưa dịch`}`);
  if (statusFile && !dryRun) writeFileSync(statusFile, JSON.stringify({ ...count, blocked, updated: Math.floor(Date.now() / 1000) }, null, 1));
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
