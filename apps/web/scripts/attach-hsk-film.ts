/**
 * Gắn video bài giảng đã dựng (kèm phụ đề WebVTT cùng tên) vào đầu các bài của một khoá, theo kế hoạch JSON.
 *
 *   tsx scripts/attach-lesson-videos.ts <plan.json> <videos-dir> [--dry-run] [--replace]
 *
 * plan.json: { "course": "<slug>", "items": [{ "lesson": "<tiền tố tiêu đề bài>", "file": "x.mp4", "title": "…", "caption": "…" }] }
 * Mỗi file x.mp4 phải có x.vtt bên cạnh. Video đặt ĐẦU bài; các khối còn lại lùi một nấc, giữ thứ tự.
 * Idempotent: bài đã có khối video cùng tiêu đề thì bỏ qua; với `--replace` thì tải bản mới lên và đổi url/transcriptUrl/durationSec
 * (bản cũ giữ trong kho để hoàn tác). Tệp được tải lên trước khi tạo dòng trỏ tới nó.
 * Biến thể cho phim HSK: phụ đề Hán–Việt trong .vtt, hiện ở nút CC (mặc định tắt) với nhãn "中文 · Tiếng Việt".
 */
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createContentItem, updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../src/lib/storage";
import { lessonTranscriptKey, lessonTranscriptKeyFromFilename, lessonVideoKey, lessonVideoKeyFromFilename } from "../src/lib/storage-keys";

const CAPTION_LABEL = "中文 · Tiếng Việt";
const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
type Item = { lesson: string; file: string; title: string; caption: string };

function durationOf(filePath: string): number {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath], { encoding: "utf8" });
  const sec = Math.round(parseFloat(out));
  if (!Number.isFinite(sec) || sec <= 0) throw new Error(`cannot read duration: ${filePath}`);
  return sec;
}

async function uploadVideo(filePath: string, ownerId: string): Promise<string> {
  const buf = await readFile(filePath);
  if (buf.byteLength === 0) throw new Error(`empty file: ${filePath}`);
  if (buf.byteLength > MAX_VIDEO_BYTES) throw new Error(`too large (${buf.byteLength}B): ${filePath}`);
  const now = new Date();
  const filename = `${ownerId}-${now.getTime()}-${randomBytes(8).toString("hex")}.mp4`;
  const key = lessonVideoKey(now, filename);
  await storageFor(key).put(key.key, buf, "video/mp4");
  return `/api/lesson-media/videos/${filename}`;
}

async function uploadVtt(filePath: string, ownerId: string): Promise<string> {
  const buf = await readFile(filePath);
  if (buf.byteLength === 0 || !buf.subarray(0, 6).toString().startsWith("WEBVTT")) throw new Error(`not a WebVTT file: ${filePath}`);
  const now = new Date();
  const filename = `${ownerId}-${now.getTime()}-${randomBytes(8).toString("hex")}.vtt`;
  const key = lessonTranscriptKey(now, filename);
  await storageFor(key).put(key.key, buf, "text/plain; charset=utf-8");
  return `/api/lesson-media/transcripts/${filename}`;
}

/** SQL thuần: prod có loại nội dung (vocab_list) mới hơn Prisma client ở đây nên không đọc lại cả dòng được. */
async function moveToTop(lessonId: string, itemId: string): Promise<void> {
  await prisma.$transaction([
    prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = "orderIndex" + 1 WHERE "lessonId" = ${lessonId} AND id <> ${itemId}`,
    prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = 0 WHERE id = ${itemId}`,
  ]);
}

async function main() {
  const [planPath, dir] = process.argv.slice(2);
  const dryRun = process.argv.includes("--dry-run");
  const replace = process.argv.includes("--replace");
  if (!planPath || !dir || dir.startsWith("--")) {
    console.error("usage: attach-lesson-videos.ts <plan.json> <videos-dir> [--dry-run] [--replace]");
    process.exit(1);
  }
  const plan = JSON.parse(await readFile(planPath, "utf8")) as { course: string; items: Item[] };
  // --staged <staged.json>: tệp đã được tải thẳng vào kho từ server dựng (stage_upload.py); ở đây chỉ kiểm tra có trên kho rồi tạo khối.
  const stagedPath = process.argv[process.argv.indexOf("--staged") + 1];
  const staged = process.argv.includes("--staged")
    ? (JSON.parse(await readFile(stagedPath!, "utf8")) as Record<string, { video: string; vtt: string; durationSec: number }>)
    : null;
  if (staged) {
    for (const p of plan.items) {
      const s = staged[p.file];
      if (!s) throw new Error(`not staged: ${p.file}`);
      for (const k of [lessonVideoKeyFromFilename(s.video), lessonTranscriptKeyFromFilename(s.vtt)]) {
        if (!k || !(await storageFor(k).exists(k.key))) throw new Error(`staged object missing in storage: ${p.file}`);
      }
    }
  } else {
    for (const p of plan.items) for (const f of [p.file, p.file.replace(/\.mp4$/, ".vtt")]) if (!existsSync(join(dir, f))) throw new Error(`missing: ${f}`);
  }
  const media = async (p: Item, actor: string) => {
    if (staged) {
      const s = staged[p.file]!;
      return { durationSec: s.durationSec, url: `/api/lesson-media/videos/${s.video}`, transcriptUrl: `/api/lesson-media/transcripts/${s.vtt}` };
    }
    const file = join(dir, p.file);
    const durationSec = durationOf(file);
    const url = await uploadVideo(file, actor);
    const transcriptUrl = await uploadVtt(file.replace(/\.mp4$/, ".vtt"), actor);
    return { durationSec, url, transcriptUrl };
  };

  const course = await prisma.course.findUnique({ where: { slug: plan.course } });
  if (!course) throw new Error(`no course ${plan.course}`);
  const owner = await prisma.courseInstructor.findFirst({ where: { courseId: course.id, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error("course has no owner");
  const actor = owner.userId;
  const lessons = await prisma.lesson.findMany({
    where: { module: { courseId: course.id } },
    select: { id: true, title: true, contentItems: { where: { type: "video" }, select: { id: true, orderIndex: true, payload: true } } },
  });

  let added = 0;
  for (const p of plan.items) {
    const hits = lessons.filter((l) => l.title.startsWith(p.lesson));
    if (hits.length !== 1) throw new Error(`expected 1 lesson for "${p.lesson}", found ${hits.length}`);
    const l = hits[0]!;
    const mine = l.contentItems.find((c) => (c.payload as { title?: string }).title === p.title);
    if (mine) {
      if (!replace) {
        console.log(`= "${l.title}": đã có video`);
        continue;
      }
      if (dryRun) {
        console.log(`(dry-run) thay video "${l.title}" ← ${p.file}`);
        continue;
      }
      const { durationSec, url, transcriptUrl } = await media(p, actor);
      await updateContentItem(actor, mine.id, { payload: { ...(mine.payload as Record<string, unknown>), url, durationSec, transcriptUrl, captionLang: "zh", captionLabel: CAPTION_LABEL } }, prisma);
      console.log(`↻ "${l.title}" ← ${p.file} (${durationSec}s)`);
      continue;
    }
    if (dryRun) {
      console.log(`(dry-run) "${l.title}" ← ${p.file}${staged ? ` (${(staged[p.file]!.durationSec / 60).toFixed(1)} phút, đã trên kho)` : ""}`);
      continue;
    }
    const { durationSec, url, transcriptUrl } = await media(p, actor);
    const created = await createContentItem(
      actor,
      l.id,
      { type: "video", payload: { url, durationSec, title: p.title, caption: p.caption, transcriptUrl, captionLang: "zh", captionLabel: CAPTION_LABEL }, orderIndex: 999 },
      prisma,
    );
    await moveToTop(l.id, created.contentItemId);
    added++;
    console.log(`✔ "${l.title}" ← ${p.file} (${durationSec}s)`);
  }
  console.log(dryRun ? "\nDry run — nothing written." : `\nĐã thêm ${added} video.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
