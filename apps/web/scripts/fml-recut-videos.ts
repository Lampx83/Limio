/**
 * Fundamental of Machine Learning: thay video đã cắt lại (lab 3.P1–3.P6 cắt đúng ranh giới câu; 3.4 chỉ còn phần MAE) và gắn
 * phần MSE/RMSE của bản quay 3.4 vào bài 3.6 — tệp đã được tải thẳng vào kho từ server dựng (stage_upload.py).
 *
 *   tsx scripts/fml-recut-videos.ts <plan.json> <staged.json> [--dry-run]
 *
 * plan.json: { "replace": [{ "itemId": "…", "file": "x.mp4", "cueFromEnd": 7 }], "add": [{ "lesson": "3.6 ", "file": "y.mp4" }] }
 * - replace: đổi url/transcriptUrl/durationSec của khối video; cuepoint giữ quizId, đặt lại atSec = durationSec − cueFromEnd
 *   (quy ước của khoá: câu hỏi dừng video ngay trước khi hết đơn vị). Các trường khác của payload giữ nguyên.
 * - add: thêm khối video lên đầu bài (bỏ qua nếu bài đã có video).
 * Bản cũ không bị xoá khỏi kho ở đây.
 */
import { readFile } from "node:fs/promises";
import { prisma } from "@feedbackme/db";
import { createContentItem, updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../src/lib/storage";
import { lessonTranscriptKeyFromFilename, lessonVideoKeyFromFilename } from "../src/lib/storage-keys";

type Staged = Record<string, { video: string; vtt: string; durationSec: number }>;
type Plan = {
  replace: Array<{ itemId: string; file: string; cueFromEnd?: number }>;
  add: Array<{ lesson: string; file: string }>;
};
type Cue = { atSec: number; quizId: string };

async function main() {
  const [planPath, stagedPath] = process.argv.slice(2);
  const dryRun = process.argv.includes("--dry-run");
  if (!planPath || !stagedPath || stagedPath.startsWith("--")) {
    console.error("usage: fml-recut-videos.ts <plan.json> <staged.json> [--dry-run]");
    process.exit(1);
  }
  const plan = JSON.parse(await readFile(planPath, "utf8")) as Plan;
  const staged = JSON.parse(await readFile(stagedPath, "utf8")) as Staged;
  const media = (file: string) => {
    const s = staged[file];
    if (!s) throw new Error(`not staged: ${file}`);
    return { durationSec: s.durationSec, url: `/api/lesson-media/videos/${s.video}`, transcriptUrl: `/api/lesson-media/transcripts/${s.vtt}` };
  };
  for (const f of [...plan.replace.map((r) => r.file), ...plan.add.map((a) => a.file)]) {
    const s = staged[f];
    if (!s) throw new Error(`not staged: ${f}`);
    for (const k of [lessonVideoKeyFromFilename(s.video), lessonTranscriptKeyFromFilename(s.vtt)]) {
      if (!k || !(await storageFor(k).exists(k.key))) throw new Error(`staged object missing in storage: ${f}`);
    }
  }

  const course = await prisma.course.findUniqueOrThrow({ where: { slug: "fundamental-of-machine-learning" } });
  const owner = await prisma.courseInstructor.findFirst({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("course has no owner");
  const actor = owner.userId;

  for (const r of plan.replace) {
    const it = await prisma.contentItem.findUniqueOrThrow({
      where: { id: r.itemId },
      select: { id: true, type: true, payload: true, lesson: { select: { title: true, module: { select: { courseId: true } } } } },
    });
    if (it.type !== "video" || it.lesson.module.courseId !== course.id) throw new Error(`${r.itemId}: không phải video của khoá`);
    const old = it.payload as Record<string, unknown> & { cuepoints?: Cue[] };
    const m = media(r.file);
    const cuepoints = (old.cuepoints ?? []).map((c) => ({ ...c, atSec: Math.max(1, m.durationSec - (r.cueFromEnd ?? 7)) }));
    const payload = { ...old, ...m, ...(old.cuepoints ? { cuepoints } : {}) };
    const before = `${old.durationSec}s cue ${(old.cuepoints ?? []).map((c) => c.atSec).join(",")}`;
    const after = `${m.durationSec}s cue ${cuepoints.map((c) => c.atSec).join(",")}`;
    if (dryRun) {
      console.log(`(dry-run) "${it.lesson.title}": ${before} → ${after}`);
      continue;
    }
    await updateContentItem(actor, it.id, { payload }, prisma);
    console.log(`↻ "${it.lesson.title}": ${before} → ${after}`);
  }

  for (const a of plan.add) {
    const lessons = await prisma.lesson.findMany({
      where: { module: { courseId: course.id }, title: { startsWith: a.lesson } },
      select: { id: true, title: true, contentItems: { where: { type: "video" }, select: { id: true } } },
    });
    if (lessons.length !== 1) throw new Error(`expected 1 lesson for "${a.lesson}", found ${lessons.length}`);
    const l = lessons[0]!;
    if (l.contentItems.length) {
      console.log(`= "${l.title}": đã có video`);
      continue;
    }
    const m = media(a.file);
    if (dryRun) {
      console.log(`(dry-run) thêm video "${l.title}" ← ${a.file} (${m.durationSec}s)`);
      continue;
    }
    const created = await createContentItem(
      actor,
      l.id,
      { type: "video", payload: { ...m, captionLang: "en", captionLabel: "English" }, orderIndex: 999 },
      prisma,
    );
    // SQL thuần: prod có loại nội dung (vocab_list) mới hơn Prisma client này nên không đọc lại cả dòng được.
    await prisma.$transaction([
      prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = "orderIndex" + 1 WHERE "lessonId" = ${l.id} AND id <> ${created.contentItemId}`,
      prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = 0 WHERE id = ${created.contentItemId}`,
    ]);
    console.log(`✔ "${l.title}" ← ${a.file} (${m.durationSec}s)`);
  }
  console.log(dryRun ? "\nDry run — nothing written." : "\nXong.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
