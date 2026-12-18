/**
 * Gắn ảnh minh hoạ + audio phát âm (+ video giải thích) vào MỘT bài của khoá English Idioms.
 *
 *   tsx --env-file=.env scripts/attach-idiom-media.ts --course english-idioms --lesson "Bài 1 ·" \
 *       (hoặc --lesson-id <mã bài> thay cho --lesson, dùng khi khoá có hai bài trùng tiền tố tên)
 *       --dir <thư mục media> --plan plan.json [--video clip.mp4 --video-title "..." [--video-vtt clip.vtt] [--replace-video]] [--dry-run]
 *
 * plan.json: [{ "n": 1, "image": "smart-cookie.webp", "alt": "...", "audio": "01.mp4", "caption": "..." }]
 *   - n: số thứ tự thành ngữ trong bài (khớp tiêu đề mục `<h3 id="muc-N-…">N. …</h3>`).
 *   - image: ảnh webp; audio: tệp .mp4 chỉ có tiếng AAC (đi chung kho video, trình duyệt phát qua <audio>).
 * Chèn ngay SAU tiêu đề của thành ngữ: ảnh minh hoạ rồi thanh phát âm.
 *
 * Idempotent: bảng tên→URL lưu ở <dir>/media-map.json (không tải lại tệp đã có); khối đã chứa URL thì bỏ qua;
 * video đã có (bài có sẵn khối video) thì không thêm. Video luôn được đặt ĐẦU bài.
 * `--video-vtt`: phụ đề WebVTT (nút CC trong trình phát). `--replace-video`: bài đã có video do công cụ này gắn (tiêu đề «Video: …»)
 * thì đổi sang tệp mới; tệp cũ vẫn nằm trong kho để hoàn tác.
 * Chỉ đọc khối richtext (prod có loại nội dung mới hơn client): xem memory prod-script-gotchas.
 */
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createContentItem, updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../src/lib/storage";
import { lessonImageKey, lessonTranscriptKey, lessonVideoKey } from "../src/lib/storage-keys";
import { titlePrefixes, wordsFor } from "./content/english-idioms/auto/lesson-lang";
import { pictureIntoPlayer, sectionHasAudio } from "./content/english-idioms/video/place";

type Op = { n: number; image?: string; alt?: string; caption?: string; audio?: string };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function figure(url: string, alt: string, caption?: string): string {
  return (
    `<figure style="margin:1rem 0"><img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" ` +
    `style="max-width:100%;max-height:60vh;width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);` +
    `border-radius:.5rem;display:block;margin-inline:auto">` +
    (caption
      ? `<figcaption style="font-size:1rem;color:rgba(127,127,127,0.95);line-height:1.6;margin:.45rem 0 0">${esc(caption)}</figcaption>`
      : "") +
    `</figure>`
  );
}
const player = (url: string, fallback: string) =>
  `<p style="margin:.6rem 0;text-align:center"><audio controls preload="none" src="${esc(url)}" style="width:100%;max-width:34rem;display:block;margin-inline:auto">` +
  `${fallback}</audio></p>`;

async function main() {
  const slug = arg("course");
  const lessonPrefix = arg("lesson");
  const lessonId = arg("lesson-id");
  const dir = arg("dir");
  const planFile = arg("plan");
  const dryRun = process.argv.includes("--dry-run");
  const videoFile = arg("video");
  const vttFile = arg("video-vtt");
  const replaceVideo = process.argv.includes("--replace-video");
  if (!slug || !(lessonPrefix || lessonId) || !dir || !planFile) {
    console.error("usage: attach-idiom-media.ts --course <slug> --lesson <tiền tố> --dir <dir> --plan plan.json [--video f.mp4] [--dry-run]");
    process.exit(1);
  }
  const plan: Op[] = JSON.parse(readFileSync(planFile, "utf8"));
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug }, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error(`khoá ${slug} chưa có chủ`);
  const lesson = await prisma.lesson.findFirst({
    where: { ...(lessonId ? { id: lessonId } : { OR: titlePrefixes(lessonPrefix!).map((p) => ({ title: { startsWith: p } })) }), module: { course: { slug } } },
    select: { id: true, title: true, contentItems: { where: { type: "richtext" }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } },
  });
  if (!lesson) throw new Error(`không có bài "${lessonId ?? `${lessonPrefix}…`}" trong ${slug}`);
  console.log(`${lesson.title}${dryRun ? " (dry-run)" : ""}`);
  const words = wordsFor(lesson.title);

  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  async function upload(file: string, kind: "image" | "video" | "transcript", mime: string): Promise<string> {
    if (map[file]) return map[file]!;
    if (dryRun) return `/dry-run/${file}`;
    const buf = readFileSync(join(dir!, file));
    const now = new Date();
    const filename = `${owner!.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file).toLowerCase()}`;
    const key = { image: lessonImageKey, video: lessonVideoKey, transcript: lessonTranscriptKey }[kind](now, filename);
    await storageFor(key).put(key.key, buf, mime);
    const url = `/api/lesson-media/${kind}s/${filename}`;
    map[file] = url;
    writeFileSync(mapFile, JSON.stringify(map, null, 2));
    console.log(`  đã tải ${file} → ${url}`);
    return url;
  }

  const edits = new Map<string, string>();
  for (const op of plan) {
    let inserted = false;
    for (const ci of lesson.contentItems) {
      let html = edits.get(ci.id) ?? String((ci.payload as { html?: string }).html ?? "");
      const m = new RegExp(`<h3[^>]*id="muc-${op.n}-[^"]*"[^>]*>.*?</h3>`, "s").exec(html);
      if (!m) continue;
      let add = "";
      let at = m.index + m[0].length;
      if (op.image) {
        const u = await upload(op.image, "image", "image/webp");
        const behind = pictureIntoPlayer(html, op.n, u); // mục đã có video: tranh chỉ dùng cho bài tập
        if (behind) {
          if (!html.includes(u)) {
            edits.set(ci.id, (html = behind.html));
            console.log(`  + mục ${op.n}: tranh cho bài tập (sau video)`);
          }
          at = behind.at;
        } else if (!html.includes(u)) add += figure(u, words.alt(op.alt ?? ""), op.caption);
        else {
          // ảnh đã gắn từ lượt trước: phần còn thiếu (audio) đặt ngay dưới ảnh, như khi gắn cùng lúc
          const end = html.indexOf("</figure>", html.indexOf(u));
          if (end >= 0) at = end + "</figure>".length;
        }
      }
      if (op.audio) {
        // mục đã có thanh phát âm (dù URL khác: tải lại tệp ra URL mới) thì không gắn thêm, kẻo bài có hai audio giống hệt (18/12/2026, bài 176–177)
        if (sectionHasAudio(html, op.n)) console.log(`  = mục ${op.n}: đã có audio`);
        else {
          const u = await upload(op.audio, "video", "video/mp4");
          if (!html.includes(u)) add += player(u, words.noAudio);
        }
      }
      if (add) {
        html = html.slice(0, at) + add + html.slice(at);
        edits.set(ci.id, html);
        console.log(`  + mục ${op.n}: ${[op.image && "ảnh", op.audio && "audio"].filter(Boolean).join(" + ")}`);
      } else console.log(`  = mục ${op.n}: đã có`);
      inserted = true;
      break;
    }
    if (!inserted) throw new Error(`không tìm thấy tiêu đề mục ${op.n} trong bài`);
  }
  for (const [id, html] of edits) {
    if (dryRun) console.log(`(dry-run) sửa khối ${id}`);
    else {
      await updateContentItem(owner.userId, id, { payload: { html } }, prisma);
      console.log(`✔ sửa khối ${id}`);
    }
  }

  if (videoFile) {
    // chọn riêng cột cần: prod có loại nội dung mới hơn client
    const existing = await prisma.contentItem.findFirst({ where: { lessonId: lesson.id, type: "video" }, select: { id: true, payload: true } });
    const old = (existing?.payload ?? {}) as { title?: string; url?: string };
    if (existing && !(replaceVideo && old.title?.startsWith("Video:"))) console.log("= bài đã có video, không thêm");
    else if (dryRun) console.log(existing ? "(dry-run) sẽ thay video" : "(dry-run) sẽ thêm video đầu bài");
    else {
      const url = await upload(videoFile, "video", "video/mp4");
      const sec = Math.round(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(dir, videoFile)], { encoding: "utf8" })));
      const extra = {
        ...(sec > 0 ? { durationSec: sec } : {}),
        ...(vttFile ? { transcriptUrl: await upload(vttFile, "transcript", "text/plain; charset=utf-8"), captionLang: "vi", captionLabel: "Tiếng Việt" } : {}),
      };
      const payload = { ...old, url, title: arg("video-title") ?? old.title ?? "Video giải thích", ...extra };
      if (existing) {
        if (old.url === url) console.log("= video mới đã gắn");
        else {
          await updateContentItem(owner.userId, existing.id, { payload }, prisma);
          console.log(`↻ thay video (${existing.id}); bản cũ: ${old.url}`);
        }
      } else {
        const { contentItemId } = await createContentItem(owner.userId, lesson.id, { type: "video", payload, orderIndex: 999 }, prisma);
        await prisma.$transaction([
          prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = "orderIndex" + 1 WHERE "lessonId" = ${lesson.id} AND id <> ${contentItemId}`,
          prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = 0 WHERE id = ${contentItemId}`,
        ]);
        console.log(`✔ thêm video đầu bài (${contentItemId})`);
      }
    }
  }
  console.log(dryRun ? "\nDry run — chưa ghi gì." : "\nXong.");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
