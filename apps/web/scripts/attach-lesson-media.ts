/**
 * Gắn ảnh / audio / video vào MỘT bài của khoá bất kỳ (dùng cho Tiếng Anh 6).
 *
 *   tsx scripts/attach-lesson-media.ts --course tieng-anh-6-tap-1 --lesson "Unit 1 · Mở đầu" --dir <thư mục> --plan plan.json [--video f.mp4 --video-title "..."] [--dry-run]
 *
 * plan.json: [{ "anchor": "muc-1-", "image": "img1.webp", "alt": "...", "audio": "k1.mp4" }]
 *   - anchor: tiền tố id của tiêu đề (h2–h4) trong bài, do import sinh ra: "muc-hoi-thoai", "muc-1-" (= "### 1. activity")…
 * Chèn ngay SAU tiêu đề: ảnh rồi thanh phát âm. Idempotent (media-map.json trong <dir>; khối đã chứa URL thì bỏ qua). Video đặt ĐẦU bài.
 * Chỉ đọc khối richtext (prod có enum mới hơn client — xem memory prod-script-gotchas).
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { prisma } from "@feedbackme/db";
import { createContentItem, updateContentItem } from "@feedbackme/core-lms";
import { storageFor } from "../src/lib/storage";
import { lessonImageKey, lessonVideoKey } from "../src/lib/storage-keys";

type Op = { anchor: string; image?: string; alt?: string; caption?: string; audio?: string };
const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const figure = (url: string, alt: string, caption?: string) =>
  `<figure style="margin:1rem 0"><img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" style="max-width:100%;max-height:60vh;width:auto;height:auto;border:1px solid rgba(127,127,127,0.32);border-radius:.5rem;display:block;margin-inline:auto">` +
  (caption ? `<figcaption style="font-size:1rem;color:rgba(127,127,127,0.95);line-height:1.6;margin:.45rem 0 0">${esc(caption)}</figcaption>` : "") + `</figure>`;
const player = (url: string) =>
  `<p style="margin:.6rem 0;text-align:center"><audio controls preload="none" src="${esc(url)}" style="width:100%;max-width:34rem;display:block;margin-inline:auto">Trình duyệt không hỗ trợ phát âm thanh.</audio></p>`;

async function main() {
  const slug = arg("course"), lessonPrefix = arg("lesson"), dir = arg("dir"), planFile = arg("plan");
  const dryRun = process.argv.includes("--dry-run"), videoFile = arg("video");
  if (!slug || !lessonPrefix || !dir || !planFile) { console.error("usage: attach-lesson-media.ts --course <slug> --lesson <tiền tố> --dir <dir> --plan plan.json [--video f.mp4] [--dry-run]"); process.exit(1); }
  const plan: Op[] = JSON.parse(readFileSync(planFile, "utf8"));
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug }, role: "owner" }, select: { userId: true } });
  if (!owner) throw new Error(`khoá ${slug} chưa có chủ`);
  const lesson = await prisma.lesson.findFirst({
    where: { title: { startsWith: lessonPrefix }, module: { course: { slug } } },
    select: { id: true, title: true, contentItems: { where: { type: "richtext" }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } },
  });
  if (!lesson) throw new Error(`không có bài "${lessonPrefix}…" trong ${slug}`);
  console.log(`${lesson.id} · ${lesson.title}${dryRun ? " (dry-run)" : ""}`);
  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  async function upload(file: string, kind: "image" | "video", mime: string): Promise<string> {
    if (map[file]) return map[file]!;
    if (dryRun) return `/dry-run/${file}`;
    const buf = readFileSync(join(dir, file)); const now = new Date();
    const filename = `${owner!.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file).toLowerCase()}`;
    const key = kind === "image" ? lessonImageKey(now, filename) : lessonVideoKey(now, filename);
    await storageFor(key).put(key.key, buf, mime);
    const url = `/api/lesson-media/${kind === "image" ? "images" : "videos"}/${filename}`;
    map[file] = url; writeFileSync(mapFile, JSON.stringify(map, null, 2)); console.log(`  đã tải ${file} → ${url}`);
    return url;
  }
  const edits = new Map<string, string>();
  for (const op of plan) {
    let inserted = false;
    for (const ci of lesson.contentItems) {
      let html = edits.get(ci.id) ?? String((ci.payload as { html?: string }).html ?? "");
      const m = new RegExp(`<h[2-4][^>]*id="${op.anchor}[^"]*"[^>]*>.*?</h[2-4]>`, "s").exec(html);
      if (!m) continue;
      let add = "";
      if (op.image) { const u = await upload(op.image, "image", "image/webp"); if (!html.includes(u)) add += figure(u, op.alt ?? "", op.caption); }
      if (op.audio) { const u = await upload(op.audio, "video", "video/mp4"); if (!html.includes(u)) add += player(u); }
      if (add) { const at = m.index + m[0].length; html = html.slice(0, at) + add + html.slice(at); edits.set(ci.id, html); console.log(`  + ${op.anchor}: ${[op.image && "ảnh", op.audio && "audio"].filter(Boolean).join(" + ")}`); }
      else console.log(`  = ${op.anchor}: đã có`);
      inserted = true; break;
    }
    if (!inserted) throw new Error(`không tìm thấy tiêu đề "${op.anchor}" trong bài`);
  }
  for (const [id, html] of edits) {
    if (dryRun) console.log(`(dry-run) sửa khối ${id}`);
    else { await updateContentItem(owner.userId, id, { payload: { html } }, prisma); console.log(`✔ sửa khối ${id}`); }
  }
  if (videoFile) {
    const existing = await prisma.contentItem.findFirst({ where: { lessonId: lesson.id, type: "video" }, select: { id: true } });
    if (existing) console.log("= bài đã có video, không thêm");
    else if (dryRun) console.log("(dry-run) sẽ thêm video đầu bài");
    else {
      const url = await upload(videoFile, "video", "video/mp4");
      const { contentItemId } = await createContentItem(owner.userId, lesson.id, { type: "video", payload: { url, title: arg("video-title") ?? "Video giải thích" }, orderIndex: 999 }, prisma);
      await prisma.$transaction([
        prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = "orderIndex" + 1 WHERE "lessonId" = ${lesson.id} AND id <> ${contentItemId}`,
        prisma.$executeRaw`UPDATE "ContentItem" SET "orderIndex" = 0 WHERE id = ${contentItemId}`,
      ]);
      console.log(`✔ thêm video đầu bài (${contentItemId})`);
    }
  }
  console.log(dryRun ? "\nDry run — chưa ghi gì." : "\nXong.");
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
