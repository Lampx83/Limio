/**
 * Thêm hộp «Did you know?» / «Behind the words» (kèm nguồn đã đọc) và dòng «Read more» (Wiktionary) vào các bài English Idioms.
 * Chạy trong container có DB (idiom-attach trên 224):
 *
 *   npx tsx scripts/content/english-idioms/nguon/them-hop.ts --data hop-data.json --from 6 --to 175 --backup <thư mục> [--dry-run]
 *   npx tsx scripts/content/english-idioms/nguon/them-hop.ts --data hop-data.json --lessons 6,7 --backup <thư mục>
 *
 * `--tranh tranh-url.json`: {tên thành ngữ: địa chỉ tranh} do tai-tranh.ts ghi; hộp nào có tranh thì hiện tranh dưới tiêu đề.
 * Dữ liệu `hop-data.json` do nguon/xuat.py làm trên 232. Bài Book 1 (1–5) đã làm tay nên mặc định bỏ qua (--from 6).
 * Sửa tại chỗ (giữ id mục), ghi bản cũ ra --backup trước. Chạy lại an toàn: hộp cũ của chính nó được thay, không nhân đôi.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@feedbackme/db";
import { updateContentItem } from "@feedbackme/core-lms";
import { addBoxes, norm, type Entry } from "./chen-hop";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const dataFile = arg("data"), backupDir = arg("backup"), dry = process.argv.includes("--dry-run");
  if (!dataFile || !backupDir) throw new Error("thiếu --data hoặc --backup, xem đầu tệp");
  const data = JSON.parse(readFileSync(dataFile.startsWith("/") ? dataFile : join(__dirname, dataFile), "utf8")) as Record<string, Entry>;
  const pictures = arg("tranh") ? (JSON.parse(readFileSync(arg("tranh")!.startsWith("/") ? arg("tranh")! : join(__dirname, arg("tranh")!), "utf8")) as Record<string, string>) : {};
  for (const [name, url] of Object.entries(pictures)) if (data[name]?.origin) data[name]!.origin!.image = url;
  const list = arg("lessons")?.split(",").map(Number);
  const from = Number(arg("from") ?? 6), to = Number(arg("to") ?? 175);
  const numbers = list ?? Array.from({ length: to - from + 1 }, (_, i) => from + i);
  mkdirSync(backupDir, { recursive: true });
  const total = { lessons: 0, changed: 0, boxes: 0, more: 0, history: 0, words: 0, noData: [] as string[] };
  for (const n of numbers) {
    const found = await prisma.lesson.findMany({
      where: { title: { startsWith: `Lesson ${n} ·` }, isHidden: false, module: { isHidden: false, course: { slug: "english-idioms" } } },
      select: { id: true, title: true, module: { select: { courseId: true } }, contentItems: { where: { type: "richtext" }, select: { id: true, orderIndex: true, payload: true } } },
    });
    if (found.length !== 1) { console.log(`Lesson ${n}: cần đúng một bài đang hiện, thấy ${found.length} — bỏ qua`); continue; }
    const lesson = found[0]!;
    const body = lesson.contentItems.find((i) => String((i.payload as { html?: string }).html).includes('id="muc-1-'));
    if (!body) { console.log(`${lesson.title}: không thấy khối thành ngữ — bỏ qua`); continue; }
    const html = String((body.payload as { html: string }).html);
    const names = [...html.matchAll(/<h3 id="muc-\d-[^"]*"[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => norm(m[1]!).replace(/^\d+\.\s*/, ""));
    const entries: Record<string, Entry> = {};
    for (const name of names) {
      const e = data[name];
      if (e) { entries[name] = e; if (e.origin) total[e.origin.kind]++, total.boxes++; if (e.more) total.more++; } else total.noData.push(name);
    }
    const next = addBoxes(html, entries);
    total.lessons++;
    console.log(`${lesson.title}${dry ? " (dry-run)" : ""}: ${next.added.length}/${names.length} thành ngữ${next.html === html ? " — không đổi" : ""}`);
    if (next.html === html) continue;
    total.changed++;
    writeFileSync(join(backupDir, `hop-${n}-${Date.now()}.json`), JSON.stringify({ id: body.id, payload: body.payload }, null, 1));
    if (dry) continue;
    const owner = await prisma.courseInstructor.findFirstOrThrow({ where: { courseId: lesson.module.courseId, role: "owner" }, select: { userId: true } });
    await updateContentItem(owner.userId, body.id, { payload: { ...(body.payload as object), html: next.html } }, prisma);
  }
  console.log(`\nTổng: ${total.lessons} bài, ${total.changed} bài đổi${dry ? " (dry-run, chưa ghi)" : ""}; hộp ${total.boxes} (Did you know ${total.history}, Behind the words ${total.words}), Read more ${total.more}; chưa có dữ liệu cho ${total.noData.length} thành ngữ${total.noData.length ? ": " + total.noData.slice(0, 12).join(" | ") : ""}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
