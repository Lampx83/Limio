/**
 * Bổ sung vào bài web Book 1 những gì sách lật có (chạy trong container có DB, như apply-video.ts):
 *   npx tsx scripts/content/english-idioms/book/web-parity.ts --backup <thư mục> [--dry-run]
 * Mỗi thành ngữ thêm «đọc thêm» (nguồn của sách, `lookups.json`) và dấu AR (tranh có tệp nhận diện, `../ar/book-pictures.json`).
 * Sửa tại chỗ (giữ id mục), ghi bản cũ ra --backup trước. Chạy lại an toàn.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import LOOKUPS from "./lookups.json";
import PICTURES from "../ar/book-pictures.json";
import { addParity, type Extra } from "./webParity";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || !process.argv[i + 1]) throw new Error(`thiếu --${name}`);
  return process.argv[i + 1]!;
};
const norm = (s: string) => s.replace(/’/g, "'").toLowerCase();
const lookups = new Map(Object.entries(LOOKUPS as Record<string, { label: string; url: string }>).map(([k, v]) => [norm(k), v]));
const pictures = new Map((PICTURES as { term: string; page: number }[]).map((p) => [norm(p.term), p]));

async function main() {
  const backupDir = arg("backup"), dry = process.argv.includes("--dry-run");
  mkdirSync(backupDir, { recursive: true });
  const source = JSON.parse(readFileSync(join(__dirname, "source", "book1.json"), "utf8")) as { lessons: { title: string; items: { payload: { html: string } }[] }[] };
  for (const [index, src] of source.lessons.entries()) {
    const n = /^Lesson (\d+) ·/.exec(src.title)?.[1];
    if (!n) continue;
    const found = await prisma.lesson.findMany({
      where: { title: { startsWith: `Lesson ${n} ·` }, isHidden: false, module: { isHidden: false, course: { slug: "english-idioms" } } },
      select: { id: true, title: true, module: { select: { courseId: true } }, contentItems: { where: { type: "richtext" }, select: { id: true, orderIndex: true, payload: true } } },
    });
    if (found.length !== 1) throw new Error(`cần đúng một bài đang hiện «Lesson ${n} ·», thấy ${found.length}`);
    const lesson = found[0]!;
    const body = lesson.contentItems.find((i) => String((i.payload as { html?: string }).html).includes('id="muc-1-'));
    if (!body) throw new Error(`${lesson.title}: không thấy khối thành ngữ`);
    const html = String((body.payload as { html: string }).html);
    const names = [...html.matchAll(/<h3 id="muc-\d-[^"]*"[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, "").replace(/^\s*\d+\.\s*/, "").trim());
    const extras: Extra[] = names.map((idiom) => ({ idiom, more: lookups.get(norm(idiom)), ar: pictures.get(norm(idiom)) ? { page: pictures.get(norm(idiom))!.page } : undefined }));
    const next = addParity(html, extras);
    const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
    const backup = join(backupDir, `parity-${n}-${Date.now()}.json`);
    writeFileSync(backup, JSON.stringify({ id: body.id, payload: body.payload }, null, 1));
    console.log(`${lesson.title}${dry ? " (dry-run)" : ""}: ${next === html ? "đã đủ, không đổi" : "thêm khối"} — bản cũ ${backup} [${index}]`);
    if (!dry && next !== html) await updateContentItem(owner.userId, body.id, { payload: { ...(body.payload as object), html: next } }, prisma);
  }
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
