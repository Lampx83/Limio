/** Việc của từng món: nhận một việc đã giao, làm ra nội dung, gắn vào đúng bài. Đã có rồi (và không bị bắt làm lại) thì thôi. */
import { randomBytes } from "node:crypto";
import type OpenAI from "openai";
import sharp from "sharp";
import { prisma } from "@feedbackme/db";
import {
  claimNarrationForGeneration,
  createContentItem,
  createQuestion,
  createQuiz,
  narrationState,
  saveNarrationScript,
  updateContentItem,
} from "@feedbackme/core-lms";
import { runNarrationJob } from "@/lib/narration/job";
import { listNarrationVoices } from "@/lib/narration/tts";
import { storageFor } from "@/lib/storage";
import { lessonImageKey } from "@/lib/storage-keys";
import { productionAsk } from "./ai";
import { leadingPicture, lectureScript, readingMarkdown, withPicture } from "./content";
import { pendingPictureKey, type claimJob } from "./jobs";
import { pickSource } from "./source";
import type { Painter } from "./vidgen";
import { checkPicture, chooseScene, writeQuestions, writeReading, writeTerms } from "./writer";

export type Job = NonNullable<Awaited<ReturnType<typeof claimJob>>>;
export type Tools = { openai: (userId: string) => Promise<OpenAI>; painter: Painter | null; sleep: (ms: number) => Promise<unknown> };

const PICTURE_WAIT_MS = 3 * 60 * 60_000;

/** Nội dung được ghi dưới tên chủ khoá. */
async function ownerOf(courseId: string): Promise<string> {
  const owner = await prisma.courseInstructor.findFirst({ where: { courseId, role: "owner" }, orderBy: { createdAt: "asc" } });
  if (!owner) throw new Error("Khoá không có chủ khoá");
  return owner.userId;
}

async function lessonOf(job: Job) {
  if (!job.lesson) throw new Error("Món này phải làm theo từng bài");
  return prisma.lesson.findUniqueOrThrow({
    where: { id: job.lesson.id },
    select: { id: true, title: true, module: { select: { title: true, course: { select: { modules: { orderBy: { orderIndex: "asc" }, select: { title: true, lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } } } } } } } } },
  });
}

async function readingOf(lessonId: string) {
  const item = await prisma.contentItem.findFirst({ where: { lessonId, type: "markdown" }, orderBy: { createdAt: "asc" } });
  return item ? { id: item.id, body: String((item.payload as { body?: unknown }).body ?? "") } : null;
}

async function requireReading(lessonId: string) {
  const reading = await readingOf(lessonId);
  if (!reading) throw new Error("Bài chưa có bài đọc");
  return reading;
}

const askAs = async (userId: string, tools: Tools) => productionAsk(userId, await tools.openai(userId));

export async function makeReading(job: Job, tools: Tools): Promise<void> {
  const lesson = await lessonOf(job);
  const old = await readingOf(lesson.id);
  if (old && !job.note) return;
  const userId = await ownerOf(job.course.id);
  const production = await prisma.courseProduction.findUnique({ where: { courseId: job.course.id }, select: { sourceText: true } });
  const { modules } = lesson.module.course;
  const order = modules.flatMap((m) => m.lessons.map((l) => l.id));
  const place = { lesson: lesson.title, chapter: lesson.module.title, position: order.indexOf(lesson.id) / Math.max(order.length - 1, 1) };
  const { reading, problems } = await writeReading(await askAs(userId, tools), {
    course: job.course.title,
    brief: job.course.brief,
    outline: modules.map((m) => `${m.title}: ${m.lessons.map((l) => l.title).join("; ")}`).join("\n"),
    lesson: lesson.title,
    chapter: lesson.module.title,
    source: production?.sourceText ? pickSource(production.sourceText, place) : undefined,
    previous: old?.body,
    note: job.note,
  });
  if (problems.length) console.log(`[san-xuat] ${lesson.title}: đã sửa sau khi soát: ${problems.join(" | ")}`);
  let body = readingMarkdown(reading);
  const picture = old && leadingPicture(old.body);
  if (picture) body = withPicture(body, picture.url, picture.alt);
  if (old) await updateContentItem(userId, old.id, { payload: { body } });
  else await createContentItem(userId, lesson.id, { type: "markdown", payload: { body }, orderIndex: 0 });
}

export async function makeExercises(job: Job, tools: Tools): Promise<void> {
  const lesson = await lessonOf(job);
  const has = await prisma.quiz.count({ where: { lessonId: lesson.id, isHidden: false, questions: { some: {} } } });
  if (has && !job.note) return;
  const reading = await requireReading(lesson.id);
  const userId = await ownerOf(job.course.id);
  const { questions, dropped } = await writeQuestions(await askAs(userId, tools), { lesson: lesson.title, body: reading.body, note: job.note });
  if (dropped) console.log(`[san-xuat] ${lesson.title}: bỏ ${dropped} câu hỏi vì làm lại ra đáp án khác`);
  const { quizId } = await createQuiz(userId, { courseId: job.course.id, lessonId: lesson.id }, { title: `Luyện tập: ${lesson.title}`.slice(0, 200) });
  // Ẩn tới khi đủ câu: đứt giữa chừng thì lần sau không tưởng nhầm là đã có bài tập.
  await prisma.quiz.update({ where: { id: quizId }, data: { isHidden: true } });
  for (const question of questions) await createQuestion(userId, quizId, question);
  await prisma.$transaction([
    prisma.quiz.updateMany({ where: { lessonId: lesson.id, id: { not: quizId } }, data: { isHidden: true } }),
    prisma.quiz.update({ where: { id: quizId }, data: { isHidden: false } }),
  ]);
}

export async function makeFlashcards(job: Job, tools: Tools): Promise<void> {
  const lesson = await lessonOf(job);
  const old = await prisma.contentItem.findFirst({ where: { lessonId: lesson.id, type: "vocab_list" }, orderBy: { createdAt: "asc" } });
  if (old && !job.note) return;
  const reading = await requireReading(lesson.id);
  const userId = await ownerOf(job.course.id);
  const items = await writeTerms(await askAs(userId, tools), { lesson: lesson.title, body: reading.body, note: job.note });
  const payload = { title: "Từ cần nhớ", items };
  if (old) await updateContentItem(userId, old.id, { payload });
  else await createContentItem(userId, lesson.id, { type: "vocab_list", payload, orderIndex: 1 });
}

/** Tranh bị chê thì vẽ lại, tối đa chừng này bản; bản cuối vẫn dùng và ghi lại lời chê để người xem lại. */
const PICTURE_TRIES = 3;
type Pending = { id: string; alt: string; tries: number };

export async function makePicture(job: Job, tools: Tools): Promise<void> {
  const { painter } = tools;
  if (!painter) throw new Error("Máy này chưa có khoá của máy vẽ");
  const lesson = await lessonOf(job);
  const first = await requireReading(lesson.id);
  if (leadingPicture(first.body) && !job.note) return;
  const userId = await ownerOf(job.course.id);
  const ask = await askAs(userId, tools);
  const key = pendingPictureKey(job.id);
  const submit = async (tries: number, complaint?: string): Promise<Pending> => {
    const note = [job.note, complaint].filter(Boolean).join("; ");
    const { scene, alt } = await chooseScene(ask, { course: job.course.title, lesson: lesson.title, body: first.body, note });
    const pending = { id: await painter.submit(scene), alt, tries };
    const value = JSON.stringify(pending);
    await prisma.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
    return pending;
  };
  const saved = await prisma.siteSetting.findUnique({ where: { key } });
  let pending = saved ? (JSON.parse(saved.value) as Pending) : await submit(1);

  let drawn: Buffer;
  for (;;) {
    drawn = await waitForPicture(painter, pending.id, tools, key);
    const problem = await checkPicture(ask, await sharp(drawn).resize({ width: 1024, withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer(), pending.alt);
    if (!problem) break;
    console.log(`[san-xuat] ${lesson.title}: tranh bản ${pending.tries} bị chê: ${problem}`);
    if (pending.tries >= PICTURE_TRIES) break;
    const rejected = pending.id;
    pending = await submit(pending.tries + 1, problem);
    await painter.remove(rejected);
  }
  const webp = await sharp(drawn).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const filename = `${userId}-${Date.now()}-${randomBytes(8).toString("hex")}.webp`;
  const imageKey = lessonImageKey(new Date(), filename);
  await storageFor(imageKey).put(imageKey.key, webp, "image/webp");
  // Đọc lại: trong lúc chờ, bài đọc có thể đã được sửa.
  const reading = await requireReading(lesson.id);
  await updateContentItem(userId, reading.id, { payload: { body: withPicture(reading.body, `/api/lesson-media/images/${filename}`, pending.alt) } });
  await painter.remove(pending.id);
  await prisma.siteSetting.deleteMany({ where: { key } });
}

/** Máy vẽ dùng chung GPU nên có thể phải chờ lâu. */
async function waitForPicture(painter: Painter, id: string, tools: Tools, key: string): Promise<Buffer> {
  const deadline = Date.now() + PICTURE_WAIT_MS;
  let state = await painter.state(id);
  while (state === "busy" && Date.now() < deadline) {
    await tools.sleep(30_000);
    state = await painter.state(id);
  }
  if (state === "busy") throw new Error("Chờ máy vẽ quá 3 giờ, sẽ hỏi lại");
  if (state === "failed") {
    await prisma.siteSetting.deleteMany({ where: { key } });
    throw new Error("Máy vẽ không vẽ được tranh này");
  }
  return painter.file(id);
}

export async function makeAudio(job: Job): Promise<void> {
  const lesson = await lessonOf(job);
  const reading = await requireReading(lesson.id);
  const { id } = await saveNarrationScript(lesson.id, "lecture", lectureScript(reading.body));
  const before = await prisma.lessonNarration.findUniqueOrThrow({ where: { id } });
  if (narrationState(before) === "ready" && !job.note) return;
  const list = await listNarrationVoices();
  const voice = list.default ?? list.voices.find((v) => v.language === "vi")?.voice;
  if (!voice) throw new Error("Chưa cấu hình giọng đọc (Quản trị › Tích hợp)");
  if (!(await claimNarrationForGeneration(id))) throw new Error("Giọng đọc của bài đang được tạo ở nơi khác");
  await runNarrationJob(id, { lecturer: voice });
  const after = await prisma.lessonNarration.findUniqueOrThrow({ where: { id } });
  if (after.status !== "ready") throw new Error(after.error ?? "Tạo giọng không xong");
}

export const MACHINES: Record<string, (job: Job, tools: Tools) => Promise<void>> = {
  web: makeReading,
  exercises: makeExercises,
  flashcards: makeFlashcards,
  pictures: makePicture,
  audio: makeAudio,
};
