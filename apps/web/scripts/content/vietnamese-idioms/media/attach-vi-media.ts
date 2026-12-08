/**
 * Gắn ảnh minh hoạ (s01..s30.webp) vào các bài của khoá Vietnamese Idioms (Book 1), ngay SAU tiêu đề từng thành ngữ.
 *
 *   cd apps/web && pnpm exec tsx scripts/content/vietnamese-idioms/media/attach-vi-media.ts \
 *       [--course vietnamese-idioms] [--dir <thư mục ảnh, mặc định ./out>] [--films <thư mục vNN.mp4>] [--only 1,2,3] [--dry-run]
 *
 * --films: thành ngữ nào có phim vNN.mp4 (fetch-vi-films.py tải từ Vidgen) thì gắn PHIM thay tranh, tranh sNN.webp làm ảnh bìa
 * (như khoá English: phải xem đủ phim mới xong bài). Chưa có phim thì vẫn gắn tranh; mục đã có phim thì lượt gắn tranh không đè lên.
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
import { figure, filmFigure, hasFilm, insertAfterHeading } from "./attachHtml";
import { storageFor } from "../../../../src/lib/storage";
import { lessonImageKey, lessonVideoKey } from "../../../../src/lib/storage-keys";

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
  const films = arg("films") ? resolve(arg("films")!) : undefined;
  const dryRun = process.argv.includes("--dry-run");
  const book = JSON.parse(readFileSync(join(HERE, "..", "book1.json"), "utf8")) as { idioms: BookIdiom[] };
  const owner = await prisma.courseInstructor.findFirst({ where: { course: { slug } }, orderBy: { createdAt: "asc" }, select: { userId: true } });
  if (!owner) throw new Error(`khoá ${slug} chưa có giảng viên`);

  const mapFile = join(dir, "media-map.json");
  const map: Record<string, string> = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, "utf8")) : {};
  async function upload(file: string, from = dir): Promise<string> {
    // khoá theo nội dung: ảnh vẽ lại (phim dựng lại) cùng tên tệp thì được tải lên bản mới, không dùng lại địa chỉ cũ
    const bytes = readFileSync(join(from, file));
    const slot = `${file}#${createHash("sha1").update(bytes).digest("hex").slice(0, 10)}`;
    if (map[slot]) return map[slot]!;
    if (dryRun) return `/dry-run/${file}`;
    const now = new Date();
    const video = file.endsWith(".mp4");
    const filename = `${owner!.userId}-${now.getTime()}-${randomBytes(8).toString("hex")}${extname(file).toLowerCase()}`;
    const key = video ? lessonVideoKey(now, filename) : lessonImageKey(now, filename);
    await storageFor(key).put(key.key, bytes, video ? "video/mp4" : "image/webp");
    map[slot] = `/api/lesson-media/${video ? "videos" : "images"}/${filename}`;
    writeFileSync(mapFile, JSON.stringify(map, null, 2));
    console.log(`  đã tải ${file} → ${map[slot]}`);
    return map[slot]!;
  }

  const lessons = [...new Set(book.idioms.map((i) => i.lesson))].sort((a, b) => a - b);
  let attached = 0, present = 0, missing = 0, filmed = 0;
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
      const picture = await upload(file);
      const key = `v${String(it.n).padStart(2, "0")}`;
      const film = films && existsSync(join(films, `${key}.mp4`)) ? await upload(`${key}.mp4`, films) : undefined;
      const url = film ?? picture;
      const fig = film ? filmFigure(film, picture, key, `Phim: ${it.idiom}`) : figure(picture, `Minh hoạ: ${it.idiom}`);
      let done = false;
      for (const ci of lesson.contentItems) {
        const html = edits.get(ci.id) ?? String((ci.payload as { html?: string }).html ?? "");
        const out = !film && hasFilm(html, idx + 1) ? html : insertAfterHeading(html, idx + 1, url, fig);
        if (out === null) continue;
        done = true;
        if (out === html) present++;
        else {
          edits.set(ci.id, out); film ? filmed++ : attached++;
          console.log(`  + ${lesson.title.slice(0, 20)} mục ${idx + 1} (thành ngữ ${it.n}) ${film ? "phim" : "tranh"}`);
        }
        break;
      }
      if (!done) throw new Error(`không thấy tiêu đề mục ${idx + 1} (thành ngữ ${it.n}) trong ${lesson.title}`);
    }
    for (const [id, html] of edits) {
      if (dryRun) console.log(`(dry-run) sửa khối ${id}`);
      else await updateContentItem(owner.userId, id, { payload: { html } }, prisma);
    }
  }
  console.log(`${dryRun ? "(dry-run) " : ""}gắn mới ${attached} · gắn phim ${filmed} · đã có ${present} · chưa có ảnh ${missing}`);
  await prisma.$disconnect();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
