/**
 * Áp bản vá thay thành ngữ (thay_cum.py) lên khoá english-idioms. Sửa tại chỗ; lưu bản cũ trước khi ghi. Chạy trong container trên server 224:
 *   tsx thay-cum.ts <patch.json> --media <thư mục có <mã>.webp, <mã>.mp4> --backup <tệp> [--dry-run]
 *   tsx thay-cum.ts --restore <tệp>          # trả lại như trước
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey, lessonVideoKey } from "../../../../src/lib/storage-keys";

type Option = { id: string; label: string; isCorrect: boolean; misconceptionId: string | null };
type Question = { id: string; prompt: string; explanation: string | null; options: Option[] };
type Card = { term: string; audioUrl?: string };
type Patch = {
  content: { id: string; html: string; was: string }[];
  questions: Question[];
  lessons: { id: string; description: string }[];
  cards: { lessonId: string; oldTerm: string; card: Card }[];
  replaced: string[];
};
type Backup = { content: { id: string; payload: object }[]; questions: Question[]; lessons: { id: string; description: string | null }[] };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function writeQuestion(q: Question) {
  await prisma.$transaction([
    prisma.quizQuestion.update({ where: { id: q.id }, data: { prompt: q.prompt, explanation: q.explanation }, select: { id: true } }),
    ...q.options.map((o) =>
      prisma.questionOption.update({ where: { id: o.id }, data: { label: o.label, isCorrect: o.isCorrect, misconceptionId: o.misconceptionId }, select: { id: true } }),
    ),
  ]);
}

async function main() {
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug: "english-idioms" }, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("khoá english-idioms chưa có chủ");
  const writeContent = (id: string, payload: object) => updateContentItem(owner.userId, id, { payload } as never, prisma);

  const restore = arg("restore");
  if (restore) {
    const old: Backup = JSON.parse(readFileSync(restore, "utf8"));
    for (const c of old.content) await writeContent(c.id, c.payload);
    for (const q of old.questions) await writeQuestion(q);
    for (const l of old.lessons) await prisma.lesson.update({ where: { id: l.id }, data: { description: l.description }, select: { id: true } });
    console.log(`đã trả lại ${old.content.length} khối, ${old.questions.length} câu hỏi, ${old.lessons.length} mô tả`);
    return;
  }

  const patch: Patch = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
  const media = arg("media")!;
  const backupFile = arg("backup")!;
  const dry = process.argv.includes("--dry-run");
  if (!media || !backupFile) throw new Error("thiếu --media hoặc --backup");
  // --bo-anh tm-01,tm-04: tranh đang vẽ lại thì đưa chữ, tiếng lên trước (không để tên mới đứng cạnh tranh cũ), gắn tranh sau bằng attach-idiom-media.ts
  const later = new Set((arg("bo-anh") ?? "").split(",").filter(Boolean));
  for (const c of patch.content) for (const id of later) c.html = c.html.replace(new RegExp(`<figure[^>]*><img src="\\{\\{IMG:${id}\\}\\}"[^>]*></figure>`, "g"), "");
  const missing = patch.replaced.flatMap((id) => [...(later.has(id) ? [] : [`${id}.webp`]), `${id}.mp4`]).filter((f) => !existsSync(join(media, f)));
  if (missing.length && !dry) throw new Error(`thiếu tệp: ${missing.join(", ")}`);

  const items = await prisma.contentItem.findMany({ where: { id: { in: patch.content.map((c) => c.id) }, type: "richtext" }, select: { id: true, payload: true } });
  const now = new Map(items.map((i) => [i.id, i.payload as { html: string }]));
  const moved = patch.content.filter((c) => now.get(c.id)?.html !== c.was);
  if (moved.length) throw new Error(`${moved.length} khối đã đổi sau lúc xuất khoá, hãy xuất lại rồi dựng lại bản vá`);

  const blocks: { id: string; payload: { items: Card[] }; next: Card[] }[] = [];
  for (const { lessonId, oldTerm, card } of patch.cards) {
    const lists = await prisma.contentItem.findMany({ where: { lessonId, type: "vocab_list", isHidden: false }, select: { id: true, payload: true } });
    const list = lists.find((l) => (l.payload as { items: Card[] }).items.some((i) => i.term.toLowerCase() === oldTerm.toLowerCase()));
    if (!list) throw new Error(`không thấy thẻ «${oldTerm}»`);
    let block = blocks.find((b) => b.id === list.id);
    if (!block) {
      const payload = list.payload as { items: Card[] };
      blocks.push((block = { id: list.id, payload, next: payload.items }));
    }
    block.next = block.next.map((i) => (i.term.toLowerCase() === oldTerm.toLowerCase() ? card : i));
  }

  const questions = await prisma.quizQuestion.findMany({
    where: { id: { in: patch.questions.map((q) => q.id) } },
    select: { id: true, prompt: true, explanation: true, options: { select: { id: true, label: true, isCorrect: true, misconceptionId: true } } },
  });
  if (questions.length !== patch.questions.length) throw new Error(`chỉ thấy ${questions.length}/${patch.questions.length} câu hỏi`);
  const lessons = await prisma.lesson.findMany({ where: { id: { in: patch.lessons.map((l) => l.id) } }, select: { id: true, description: true } });

  console.log(`${patch.content.length} khối, ${blocks.length} bộ thẻ, ${patch.questions.length} câu hỏi, ${patch.lessons.length} mô tả`);
  if (dry) return console.log(`(dry-run) không ghi gì${missing.length ? `; còn thiếu ${missing.length} tệp ảnh/tiếng` : ""}`);

  if (existsSync(backupFile)) throw new Error(`${backupFile} đã có: đổi tên khác để không đè bản lưu`);
  const backup: Backup = {
    content: [...items.map((i) => ({ id: i.id, payload: i.payload as object })), ...blocks.map((b) => ({ id: b.id, payload: b.payload }))],
    questions,
    lessons,
  };
  writeFileSync(backupFile, JSON.stringify(backup));

  const urls = new Map<string, string>();
  for (const id of patch.replaced) {
    for (const [tag, ext, folder, mime, keyOf] of [
      ["IMG", ".webp", "images", "image/webp", lessonImageKey],
      ["AUD", ".mp4", "videos", "video/mp4", lessonVideoKey],
    ] as const) {
      if (tag === "IMG" && later.has(id)) continue;
      const at = new Date();
      const filename = `${owner.userId}-${at.getTime()}-${randomBytes(8).toString("hex")}${ext}`;
      const key = keyOf(at, filename);
      await storageFor(key).put(key.key, readFileSync(join(media, id + ext)), mime);
      urls.set(`{{${tag}:${id}}}`, `/api/lesson-media/${folder}/${filename}`);
    }
  }
  const fill = (text: string) => text.replace(/\{\{(?:IMG|AUD):[\w-]+\}\}/g, (m) => {
    const url = urls.get(m);
    if (!url) throw new Error(`không có tệp cho ${m}`);
    return url;
  });

  for (const c of patch.content) await writeContent(c.id, { ...now.get(c.id), html: fill(c.html) });
  for (const b of blocks) await writeContent(b.id, { ...b.payload, items: b.next.map((i) => (i.audioUrl ? { ...i, audioUrl: fill(i.audioUrl) } : i)) });
  for (const q of patch.questions) await writeQuestion(q);
  for (const l of patch.lessons) await prisma.lesson.update({ where: { id: l.id }, data: { description: l.description }, select: { id: true } });
  writeFileSync(join(media, "media-map.json"), JSON.stringify(Object.fromEntries(urls), null, 1));
  console.log(`xong. Bản cũ lưu ở ${backupFile}`);
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
