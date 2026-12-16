/** Việc của từng món: nhận một việc đã giao, làm ra nội dung, gắn vào đúng bài. Đã có rồi (và không bị bắt làm lại) thì thôi. */
import { randomBytes } from "node:crypto";
import type OpenAI from "openai";
import sharp from "sharp";
import { prisma } from "@feedbackme/db";
import { DEFAULT_MODEL, assertWithinCaps, callJsonModel, recordAiUsage } from "@feedbackme/core-feedback";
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
import { cleanReading, leadingPicture, lectureScript, questionInput, readingMarkdown, withPicture, type Draft } from "./content";
import { pendingPictureKey, type claimJob } from "./jobs";
import { SOURCE_LIMIT } from "./outline";
import type { Painter } from "./vidgen";

export type Job = NonNullable<Awaited<ReturnType<typeof claimJob>>>;
export type Tools = { openai: () => Promise<OpenAI>; painter: Painter | null; sleep: (ms: number) => Promise<unknown> };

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
    select: { id: true, title: true, module: { select: { title: true, course: { select: { modules: { orderBy: { orderIndex: "asc" }, select: { title: true, lessons: { orderBy: { orderIndex: "asc" }, select: { title: true } } } } } } } } },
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

async function ask<T>(userId: string, tools: Tools, system: string, user: string, name: string, schema: object, maxTokens: number): Promise<T> {
  await assertWithinCaps(userId, prisma, "generator");
  const { data, inputTokens, outputTokens } = await callJsonModel<T>(await tools.openai(), DEFAULT_MODEL, system, user, name, schema as Record<string, unknown>, maxTokens);
  await recordAiUsage(userId, DEFAULT_MODEL, inputTokens, outputTokens, prisma);
  return data;
}

const object = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });
const STRING = { type: "string" };

const READING_SYSTEM = [
  "Bạn là người biên soạn bài học. Viết bài đọc cho đúng một bài trong khoá, cho đúng người học được mô tả.",
  "Gồm: intro (2–4 câu nói bài này giúp làm được gì), 3–5 sections (heading ngắn, body vài đoạn markdown, có ví dụ cụ thể), summary (3–5 ý).",
  "Không lặp lại nội dung của bài khác trong dàn bài. Không bịa số liệu, trích dẫn hay tên tài liệu.",
  "Viết bằng tiếng Việt, trừ khi mô tả khoá yêu cầu ngôn ngữ khác. Trả JSON.",
].join(" ");
const READING_SCHEMA = object({
  intro: STRING,
  sections: { type: "array", items: object({ heading: STRING, body: STRING }) },
  summary: { type: "array", items: STRING },
});

export async function makeReading(job: Job, tools: Tools): Promise<void> {
  const lesson = await lessonOf(job);
  const old = await readingOf(lesson.id);
  if (old && !job.note) return;
  const userId = await ownerOf(job.course.id);
  const production = await prisma.courseProduction.findUnique({ where: { courseId: job.course.id }, select: { sourceText: true } });
  const outline = lesson.module.course.modules.map((m) => `${m.title}: ${m.lessons.map((l) => l.title).join("; ")}`).join("\n");
  const prompt = [
    `Khoá: ${job.course.title}`,
    `Người học và yêu cầu: ${job.course.brief}`,
    `Dàn bài cả khoá:\n${outline}`,
    `Viết bài: «${lesson.title}» (chương «${lesson.module.title}»)`,
    production?.sourceText ? `Tài liệu của khoá (bám theo):\n"""\n${production.sourceText.slice(0, SOURCE_LIMIT)}\n"""` : "",
    old && job.note ? `Bản trước:\n"""\n${old.body.slice(0, 8000)}\n"""\nGóp ý phải sửa theo: ${job.note}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const reading = cleanReading(await ask(userId, tools, READING_SYSTEM, prompt, "lesson_reading", READING_SCHEMA, 6000));
  if (!reading.sections.length) throw new Error("AI trả bài đọc rỗng");
  let body = readingMarkdown(reading);
  const picture = old && leadingPicture(old.body);
  if (picture) body = withPicture(body, picture.url, picture.alt);
  if (old) await updateContentItem(userId, old.id, { payload: { body } });
  else await createContentItem(userId, lesson.id, { type: "markdown", payload: { body }, orderIndex: 0 });
}

const QUIZ_SYSTEM = [
  "Bạn là người ra bài tập. Từ bài đọc, viết 5 câu hỏi kiểm tra xem người học đã hiểu và dùng được chưa, bằng ngôn ngữ của bài đọc.",
  "type «mcq»: 4 lựa chọn, đúng 1; các lựa chọn sai phải là chỗ người học hay nhầm. type «true_false»: đúng 2 lựa chọn «Đúng», «Sai».",
  "Chỉ hỏi điều bài đọc có nói. explanation giải thích vì sao đáp án đúng, 1–3 câu. Trả JSON.",
].join(" ");
const QUIZ_SCHEMA = object({
  questions: {
    type: "array",
    items: object({
      type: { type: "string", enum: ["mcq", "true_false"] },
      prompt: STRING,
      explanation: STRING,
      options: { type: "array", items: object({ label: STRING, isCorrect: { type: "boolean" } }) },
    }),
  },
});

export async function makeExercises(job: Job, tools: Tools): Promise<void> {
  const lesson = await lessonOf(job);
  const has = await prisma.quiz.count({ where: { lessonId: lesson.id, isHidden: false, questions: { some: {} } } });
  if (has && !job.note) return;
  const reading = await requireReading(lesson.id);
  const userId = await ownerOf(job.course.id);
  const prompt = `${job.note ? `Góp ý của giảng viên: ${job.note}\n\n` : ""}Bài «${lesson.title}»:\n"""\n${reading.body.slice(0, 12_000)}\n"""`;
  const data = await ask<{ questions?: Draft[] }>(userId, tools, QUIZ_SYSTEM, prompt, "lesson_quiz", QUIZ_SCHEMA, 4000);
  const questions = (data.questions ?? []).flatMap((q) => questionInput(q) ?? []);
  if (!questions.length) throw new Error("AI không ra được câu hỏi dùng được");
  const { quizId } = await createQuiz(userId, { courseId: job.course.id, lessonId: lesson.id }, { title: `Luyện tập: ${lesson.title}`.slice(0, 200) });
  // Ẩn tới khi đủ câu: đứt giữa chừng thì lần sau không tưởng nhầm là đã có bài tập.
  await prisma.quiz.update({ where: { id: quizId }, data: { isHidden: true } });
  for (const question of questions) await createQuestion(userId, quizId, question);
  await prisma.$transaction([
    prisma.quiz.updateMany({ where: { lessonId: lesson.id, id: { not: quizId } }, data: { isHidden: true } }),
    prisma.quiz.update({ where: { id: quizId }, data: { isHidden: false } }),
  ]);
}

const SCENE_SYSTEM = [
  "You choose one illustration for a lesson. Describe a single concrete, realistic everyday scene that makes the main idea easy to remember.",
  "No text, letters, numbers, charts, screens with writing, or signs in the picture. Never show a child in danger.",
  "scene: one or two English sentences. alt: a short Vietnamese description of the picture. Return JSON.",
].join(" ");
const SCENE_SCHEMA = object({ scene: STRING, alt: STRING });

export async function makePicture(job: Job, tools: Tools): Promise<void> {
  const { painter } = tools;
  if (!painter) throw new Error("Máy này chưa có khoá của máy vẽ");
  const lesson = await lessonOf(job);
  const first = await requireReading(lesson.id);
  if (leadingPicture(first.body) && !job.note) return;
  const userId = await ownerOf(job.course.id);
  const key = pendingPictureKey(job.id);
  const saved = await prisma.siteSetting.findUnique({ where: { key } });
  let pending = saved ? (JSON.parse(saved.value) as { id: string; alt: string }) : null;
  if (!pending) {
    const prompt = `Course: ${job.course.title}\nLesson: ${lesson.title}\n${job.note ? `The teacher's feedback on the previous picture: ${job.note}\n` : ""}"""\n${first.body.slice(0, 4000)}\n"""`;
    const { scene, alt } = await ask<{ scene: string; alt: string }>(userId, tools, SCENE_SYSTEM, prompt, "lesson_scene", SCENE_SCHEMA, 600);
    pending = { id: await painter.submit(scene), alt };
    const value = JSON.stringify(pending);
    await prisma.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }
  // Máy vẽ dùng chung GPU nên có thể phải chờ lâu.
  const deadline = Date.now() + PICTURE_WAIT_MS;
  let state = await painter.state(pending.id);
  while (state === "busy" && Date.now() < deadline) {
    await tools.sleep(30_000);
    state = await painter.state(pending.id);
  }
  if (state === "busy") throw new Error("Chờ máy vẽ quá 3 giờ, sẽ hỏi lại");
  if (state === "failed") {
    await prisma.siteSetting.deleteMany({ where: { key } });
    throw new Error("Máy vẽ không vẽ được tranh này");
  }
  const webp = await sharp(await painter.file(pending.id)).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const filename = `${userId}-${Date.now()}-${randomBytes(8).toString("hex")}.webp`;
  const imageKey = lessonImageKey(new Date(), filename);
  await storageFor(imageKey).put(imageKey.key, webp, "image/webp");
  // Đọc lại: trong lúc chờ, bài đọc có thể đã được sửa.
  const reading = await requireReading(lesson.id);
  await updateContentItem(userId, reading.id, { payload: { body: withPicture(reading.body, `/api/lesson-media/images/${filename}`, pending.alt) } });
  await painter.remove(pending.id);
  await prisma.siteSetting.deleteMany({ where: { key } });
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
  pictures: makePicture,
  audio: makeAudio,
};
