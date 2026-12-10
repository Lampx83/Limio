/**
 * Thay tranh mực trên khoá english-idioms: tải tranh mới lên kho, đổi MỌI chỗ đang trỏ tới tranh cũ (bài, thẻ, câu hỏi). Lưu bản cũ trước khi ghi.
 *   tsx thay-tranh.ts <ve-lai.json> --media <thư mục có <mã>.webp> --backup <tệp> [--bo vl-2-5,vl-8-6] [--dry-run]
 *   tsx thay-tranh.ts --restore <tệp>
 * ve-lai.json: [{ id, code, i, old }] — `old` là địa chỉ tranh đang dùng. --bo: tranh mới chưa đạt, giữ tranh cũ.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../src/lib/storage";
import { lessonImageKey } from "../../../src/lib/storage-keys";

type Entry = { id: string; code: string; i: string; old: string };
type Question = { id: string; prompt: string; explanation: string | null; options: { id: string; label: string }[] };
type Backup = { content: { id: string; payload: object }[]; questions: Question[] };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function writeQuestion(q: Question) {
  await prisma.$transaction([
    prisma.quizQuestion.update({ where: { id: q.id }, data: { prompt: q.prompt, explanation: q.explanation }, select: { id: true } }),
    ...q.options.map((o) => prisma.questionOption.update({ where: { id: o.id }, data: { label: o.label }, select: { id: true } })),
  ]);
}

async function main() {
  const course = await prisma.course.findFirstOrThrow({ where: { slug: "english-idioms" }, select: { id: true } });
  const owner = (await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: course.id, role: "owner" }, select: { userId: true } })).userId;
  const writeContent = (id: string, payload: object) => updateContentItem(owner, id, { payload } as never, prisma);

  const restore = arg("restore");
  if (restore) {
    const old: Backup = JSON.parse(readFileSync(restore, "utf8"));
    for (const c of old.content) await writeContent(c.id, c.payload);
    for (const q of old.questions) await writeQuestion(q);
    return console.log(`đã trả lại ${old.content.length} khối, ${old.questions.length} câu hỏi`);
  }

  const skip = new Set((arg("bo") ?? "").split(",").filter(Boolean));
  const entries: Entry[] = (JSON.parse(readFileSync(process.argv[2]!, "utf8")) as Entry[]).filter((e) => !skip.has(e.id));
  const media = arg("media")!;
  const backupFile = arg("backup")!;
  const dry = process.argv.includes("--dry-run");

  const content = await prisma.contentItem.findMany({
    where: { type: { in: ["richtext", "vocab_list", "video"] }, lesson: { module: { courseId: course.id } } },
    select: { id: true, payload: true },
  });
  const questions: Question[] = await prisma.quizQuestion.findMany({
    where: { quiz: { lesson: { module: { courseId: course.id } } } },
    select: { id: true, prompt: true, explanation: true, options: { select: { id: true, label: true } } },
  });
  const uses = (value: unknown, url: string) => JSON.stringify(value).includes(url);
  const unused: string[] = [];
  for (const e of entries) {
    const c = content.filter((x) => uses(x.payload, e.old)).length;
    const q = questions.filter((x) => uses(x, e.old)).length;
    if (!c && !q) unused.push(e.code);
    if (dry) console.log(`${e.code} ${e.i}: ${c} khối bài, ${q} câu hỏi`);
  }
  const hitContent = content.filter((x) => entries.some((e) => uses(x.payload, e.old)));
  const hitQuestions = questions.filter((x) => entries.some((e) => uses(x, e.old)));
  console.log(`${entries.length} tranh → ${hitContent.length} khối bài, ${hitQuestions.length} câu hỏi; không thấy dùng ở đâu: ${unused.join(", ") || "không có"}`);
  if (dry) return console.log("(dry-run) không ghi gì");

  const missing = entries.filter((e) => !existsSync(join(media, `${e.id}.webp`))).map((e) => e.id);
  if (missing.length) throw new Error(`thiếu tranh: ${missing.join(", ")}`);
  if (existsSync(backupFile)) throw new Error(`${backupFile} đã có: đổi tên khác để không đè bản lưu`);
  const backup: Backup = { content: hitContent.map((x) => ({ id: x.id, payload: x.payload as object })), questions: hitQuestions };
  writeFileSync(backupFile, JSON.stringify(backup));

  const urls: [string, string][] = [];
  for (const e of entries) {
    const at = new Date();
    const filename = `${owner}-${at.getTime()}-${randomBytes(8).toString("hex")}.webp`;
    const key = lessonImageKey(at, filename);
    await storageFor(key).put(key.key, readFileSync(join(media, `${e.id}.webp`)), "image/webp");
    urls.push([e.old, `/api/lesson-media/images/${filename}`]);
  }
  const swap = <T>(value: T): T => JSON.parse(urls.reduce((s, [a, b]) => s.split(a).join(b), JSON.stringify(value)));

  for (const x of hitContent) await writeContent(x.id, swap(x.payload as object));
  for (const q of hitQuestions) await writeQuestion(swap(q));
  console.log(`xong. Bản cũ lưu ở ${backupFile}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
