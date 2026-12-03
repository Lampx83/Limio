/**
 * Vá HTML của khối richtext: tìm đúng MỘT chỗ `find` rồi thay bằng `replace` (hoặc chèn `insertAfter`).
 * patch.json: [{ item, find, replace }] — `item` là ContentItem richtext; không khớp đúng 1 lần thì bỏ qua và báo.
 * Idempotent theo `marker` (nếu html đã chứa marker thì bỏ qua). Luôn sao lưu payload cũ trước khi ghi.
 *   tsx scripts/patch-lesson-html.ts <patch.json> <thư mục sao lưu> [--dry-run]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [file, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!file || !dir) throw new Error("Cần <patch.json> <thư mục sao lưu>");
type Patch = { item: string; find: string; replace: string; marker: string };
const patches = JSON.parse(readFileSync(file, "utf8")) as Patch[];

async function main() {
  mkdirSync(dir!, { recursive: true });
  const stat = { applied: 0, already: 0, notOnce: 0, missing: 0 };
  const backups: any[] = [];
  for (const p of patches) {
    const it = await prisma.contentItem.findUnique({ where: { id: p.item }, select: { id: true, type: true, payload: true } });
    const html = String((it?.payload as any)?.html ?? "");
    if (!it) { stat.missing++; console.log("không thấy", p.item); continue; }
    if (html.includes(p.marker)) { stat.already++; continue; }
    const n = html.split(p.find).length - 1;
    if (n !== 1) { stat.notOnce++; console.log("khớp", n, "lần (cần 1):", p.item, p.find.slice(0, 60)); continue; }
    stat.applied++;
    if (!dry) {
      backups.push({ id: it.id, payload: it.payload });
      for (let a = 1; a <= 4; a++) {
        try { await prisma.contentItem.update({ where: { id: it.id }, data: { payload: { ...(it.payload as any), html: html.replace(p.find, () => p.replace) } }, select: { id: true } }); break; }
        catch (e) { if (a === 4) throw e; await new Promise((r) => setTimeout(r, 1500 * a)); }
      }
    }
  }
  console.log(stat);
  if (dry) console.log("DRY-RUN: chưa ghi.");
  else if (backups.length) { writeFileSync(`${dir}/backup-${Date.now()}.json`, JSON.stringify(backups)); console.log("sao lưu", backups.length, "khối trong", dir); }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
