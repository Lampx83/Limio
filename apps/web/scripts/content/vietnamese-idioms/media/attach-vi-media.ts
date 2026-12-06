/**
 * Gắn ảnh minh hoạ (s01..s30.webp) vào các bài của khoá Vietnamese Idioms (Book 1), ngay SAU tiêu đề từng thành ngữ.
 *
 *   cd apps/web && pnpm exec tsx scripts/content/vietnamese-idioms/media/attach-vi-media.ts \
 *       [--course vietnamese-idioms] [--dir <thư mục ảnh, mặc định ./out>] [--only 1,2,3] [--dry-run]
 *
 * Số thứ tự thành ngữ n (1–30) lấy từ book1.json: `lesson` là bài, thứ tự trong bài là mục `### k. …`
 * (tiêu đề h3 có id `muc-k-…` do import-course sinh). Ảnh chưa có thì bỏ qua, lượt sau gắn tiếp.
 *
 * Idempotent: tên→URL lưu ở <dir>/media-map.json (không tải lại), khối đã chứa URL thì bỏ qua.
 * Không đổi trạng thái khoá (vẫn nháp). Chỉ đọc khối richtext (prod có loại nội dung mới hơn client).
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { figure, insertAfterHeading } from "./attachHtml";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey } from "../../../../src/lib/storage-keys";

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
type BookIdiom = { n: number; lesson: number; idiom: string };

async function main() {
  const slug = arg("course") ?? "vietnamese-idioms";
  const dir = resolve(arg("dir") ?? join(HERE, "out"));
  const only = arg("only")?.split(",").map(Number);
  const dryRun = process.argv.includes("--dry-run");
  const book = JSON.parse(readFileSync(join(HERE, "..", "book1.json"), "utf8")) as { idioms: BookIdiom[] };
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug } }, orderBy: { createdAt: "asc" }, select: { userId: true } });
  if (!owner) throw new Error(`khoá ${slug} chưa có giảng viên`);

  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  async function upload(file: string): Promise<string> {
    // khoá theo nội dung: ảnh vẽ lại cùng tên tệp thì được tải lên bản mới, không dùng lại địa chỉ ảnh cũ
    const sig = existsSync(join(dir, file)) ? createHash("sha1").update(readFileSync(join(dir, file))).digest("hex").slice(0, 10) : "";
    const slot = `${file}#${sig}`;
    if (map[slot]) return map[slot]!;
    if (dryRun) return `/dry-run/${file}`;
    const now = new Date();
    const filename = `${owner!.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file).toLowerCase()}`;
    const key = lessonImageKey(now, filename);
    await storageFor(key).put(key.key, readFileSync(join(dir, file)), "image/webp");
    map[slot] = `/api/lesson-media/images/${filename}`;
    writeFileSync(mapFile, JSON.stringify(map, null, 2));
    console.log(`  đã tải ${file} → ${map[slot]}`);
    return map[slot]!;
  }

  const lessons = [...new Set(book.idioms.map((i) => i.lesson))].sort((a, b) => a - b);
  let attached = 0, present = 0, missing = 0;
  for (const L of lessons) {
    const idioms = book.idioms.filter((i) => i.lesson === L).sort((a, b) => a.n - b.n);
    const lesson = await prisma.lesson.findFirst({
      where: { title: { startsWith: `Bài ${L} ·` }, module: { course: { slug } } },
      select: { id: true, title: true, contentItems: { where: { type: "richtext" }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } },
    });
    if (!lesson) { console.log(`Bài ${L}: chưa có trong khoá, bỏ qua`); continue; }
    const edits = new Map<string, string>();
    for (const [idx, it] of idioms.entries()) {
      if (only && !only.includes(it.n)) continue;
      const file = `s${String(it.n).padStart(2, "0")}.webp`;
      if (!existsSync(join(dir, file))) { missing++; continue; }
      const url = await upload(file);
      let done = false;
      for (const ci of lesson.contentItems) {
        const html = edits.get(ci.id) ?? String((ci.payload as { html?: string }).html ?? "");
        const out = insertAfterHeading(html, idx + 1, url, figure(url, `Minh hoạ: ${it.idiom}`));
        if (out === null) continue;
        done = true;
        if (out === html) present++;
        else { edits.set(ci.id, out); attached++; console.log(`  + ${lesson.title.slice(0, 20)} mục ${idx + 1} (thành ngữ ${it.n})`); }
        break;
      }
      if (!done) throw new Error(`không thấy tiêu đề mục ${idx + 1} (thành ngữ ${it.n}) trong ${lesson.title}`);
    }
    for (const [id, html] of edits) {
      if (dryRun) console.log(`(dry-run) sửa khối ${id}`);
      else await updateContentItem(owner.userId, id, { payload: { html } }, prisma);
    }
  }
  console.log(`${dryRun ? "(dry-run) " : ""}gắn mới ${attached} · đã có ${present} · chưa có ảnh ${missing}`);
  await prisma.$disconnect();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
