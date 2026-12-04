/**
 * Đưa bản tiếng Anh (en.json do translate.py dựng) vào bài đang chạy, SỬA TẠI CHỖ (chạy trong container idiom-attach):
 *
 *   npx tsx scripts/content/english-idioms/en/apply-en.ts --content en.json --media <thư mục> --backup <thư mục> [--dry-run]
 *
 * Thư mục media có intro.{mp4,vtt,jpg} và bai001a…d.{mp4,vtt,jpg}. Tệp cũ vẫn nằm trong kho.
 * Giữ nguyên id mục, id câu hỏi và id lựa chọn nên lượt làm, tiến độ xem video vẫn gắn đúng chỗ; KHÔNG tạo quiz mới.
 * Nội dung đang chạy khác bản lúc dựng en.json thì dừng, không ghi đè.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem, updateLesson, updateQuestion, updateQuiz } from "@feedbackme/core-lms";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey, lessonTranscriptKey, lessonVideoKey } from "../../../../src/lib/storage-keys";

type Item = { id: string; from: string; payload: Record<string, unknown> };
type Lesson = { id: string; fromTitle: string; title: string; description: string; items: Item[] };
type Question = { id: string; key: string; fromPrompt: string; prompt: string; explanation: string; options: { id: string; from: string; label: string }[] };
type Content = { lessons: Lesson[]; quizzes: { id: string; title: string; questions: Question[] }[]; misconceptions: { id: string; name: string; description: string }[] };

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const value = i >= 0 ? process.argv[i + 1] : undefined;
  if (!value) throw new Error(`thiếu --${name}`);
  return value;
}

async function main() {
  const content = JSON.parse(readFileSync(arg("content"), "utf8")) as Content;
  const media = arg("media"), backupDir = arg("backup");
  const dryRun = process.argv.includes("--dry-run");

  const lessons = await prisma.lesson.findMany({ where: { id: { in: content.lessons.map((l) => l.id) } }, include: { contentItems: true, module: { select: { courseId: true } } } });
  const quizzes = await prisma.quiz.findMany({ where: { id: { in: content.quizzes.map((q) => q.id) } }, include: { questions: { include: { options: true } } } });
  const misconceptions = await prisma.misconception.findMany({ where: { id: { in: content.misconceptions.map((m) => m.id) } } });
  if (lessons.length !== content.lessons.length || quizzes.length !== content.quizzes.length) throw new Error("thiếu bài hoặc quiz");

  // Soát toàn bộ trước khi ghi: sai một chỗ thì không đổi gì.
  for (const spec of content.lessons) {
    const lesson = lessons.find((l) => l.id === spec.id)!;
    if (lesson.title !== spec.fromTitle) throw new Error(`bài ${spec.id}: tên đã đổi thành «${lesson.title}»`);
    for (const item of spec.items) {
      const payload = lesson.contentItems.find((i) => i.id === item.id)?.payload as { html?: string; url?: string } | undefined;
      if ((payload?.html ?? payload?.url) !== item.from) throw new Error(`mục ${item.id}: nội dung đang chạy khác bản lúc dịch`);
    }
  }
  for (const spec of content.quizzes) {
    const quiz = quizzes.find((q) => q.id === spec.id)!;
    for (const q of spec.questions) {
      const live = quiz.questions.find((x) => x.id === q.id);
      if (live?.prompt !== q.fromPrompt) throw new Error(`câu ${q.key}: đề đã khác`);
      for (const o of q.options) if (live.options.find((x) => x.id === o.id)?.label !== o.from) throw new Error(`câu ${q.key}: lựa chọn đã khác`);
    }
  }

  mkdirSync(backupDir, { recursive: true });
  const backup = join(backupDir, `truoc-tieng-anh-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify({ lessons, quizzes, misconceptions }, null, 1));
  console.log(`bản cũ: ${backup}${dryRun ? " (dry-run)" : ""}`);

  const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lessons[0]!.module.courseId, role: "owner" }, select: { userId: true } });
  const kinds = { video: ["mp4", "video/mp4", "videos", lessonVideoKey], vtt: ["vtt", "text/vtt", "transcripts", lessonTranscriptKey], poster: ["jpg", "image/jpeg", "images", lessonImageKey] } as const;
  const uploaded = new Map<string, string>();
  async function upload(slot: string, name: string): Promise<string> {
    const known = uploaded.get(`${slot}:${name}`);
    if (known) return known;
    const [ext, mime, route, keyOf] = kinds[slot as keyof typeof kinds];
    const file = join(media, `${name}.${ext}`);
    const bytes = readFileSync(file);
    const now = new Date();
    const filename = `${owner.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file)}`;
    if (!dryRun) { const key = keyOf(now, filename); await storageFor(key).put(key.key, bytes, mime); }
    const url = `/api/lesson-media/${route}/${filename}`;
    uploaded.set(`${slot}:${name}`, url);
    console.log(`  tải ${name}.${ext} (${Math.round(bytes.length / 1024)} KB) → ${url}`);
    return url;
  }
  async function fill(value: unknown): Promise<unknown> {
    if (typeof value !== "string") return value;
    let out = value;
    for (const m of value.matchAll(/\{\{(video|vtt|poster):([a-z0-9]+)\}\}/g)) out = out.replace(m[0], await upload(m[1]!, m[2]!));
    return out;
  }

  // Tải hết tệp trước, ghi nội dung sau: thiếu tệp thì bài vẫn nguyên.
  const ready: { lesson: Lesson; items: { id: string; payload: Record<string, unknown> }[] }[] = [];
  for (const spec of content.lessons) {
    const items = [];
    for (const item of spec.items) {
      const payload: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(item.payload)) payload[k] = await fill(v);
      items.push({ id: item.id, payload });
    }
    ready.push({ lesson: spec, items });
  }

  for (const { lesson, items } of ready) {
    console.log(`${lesson.fromTitle} → ${lesson.title} (${items.length} mục)`);
    if (dryRun) continue;
    for (const item of items) await updateContentItem(owner.userId, item.id, { payload: item.payload });
    await updateLesson(owner.userId, lesson.id, { title: lesson.title, description: lesson.description });
  }
  for (const spec of content.quizzes) {
    console.log(`quiz ${spec.id} → ${spec.title} (${spec.questions.length} câu, sửa tại chỗ)`);
    if (dryRun) continue;
    await updateQuiz(owner.userId, spec.id, { title: spec.title });
    for (const q of spec.questions) {
      await updateQuestion(owner.userId, q.id, { prompt: q.prompt, explanation: q.explanation });
      // sửa thẳng nhãn: updateQuestion với `options` sẽ xoá rồi tạo lại lựa chọn, mất id mà bài làm đang trỏ tới
      for (const o of q.options) await prisma.questionOption.update({ where: { id: o.id }, data: { label: o.label } });
    }
  }
  if (!dryRun) for (const m of content.misconceptions) await prisma.misconception.update({ where: { id: m.id }, data: { name: m.name, description: m.description } });
  console.log(dryRun ? "dry-run xong, chưa ghi gì" : "đã áp bản tiếng Anh");
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
