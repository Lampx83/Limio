/**
 * Thêm âm Hán Việt vào ghi chú của thẻ từ mới HSK 1 (người Việt nhớ từ nhờ âm Hán Việt quen thuộc: 学生 → học sinh).
 * hv.json: [{ item, id, term, add }] — `item` là ContentItem chứa danh sách thẻ, `id` là thẻ, `term` để đối chiếu, `add` là câu nối vào ghi chú.
 * Idempotent (ghi chú đã có "Hán Việt" thì bỏ qua). Không đọc cột `type`.
 *   tsx scripts/apply-hsk1-hanviet.ts <hv.json> <thư mục sao lưu> [--dry-run]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [file, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!file || !dir) throw new Error("Cần <hv.json> <thư mục sao lưu>");
type Row = { item: string; id: string; term: string; add: string };
const rows = JSON.parse(readFileSync(file, "utf8")) as Row[];

async function main() {
  mkdirSync(dir!, { recursive: true });
  const byItem = new Map<string, Row[]>();
  for (const r of rows) byItem.set(r.item, [...(byItem.get(r.item) ?? []), r]);
  const stat = { applied: 0, already: 0, mismatch: 0, missing: 0 };
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  for (const [id, list] of byItem) {
    const it = await prisma.contentItem.findUnique({ where: { id }, select: { id: true, payload: true } });
    if (!it) { stat.missing += list.length; continue; }
    const np = JSON.parse(JSON.stringify(it.payload));
    let changed = false;
    for (const r of list) {
      const card = (np.items as any[] | undefined)?.find((c) => c.id === r.id);
      if (!card || card.term !== r.term) { stat.mismatch++; continue; }
      const note = String(card.note ?? "").trim();
      if (note.includes("Hán Việt")) { stat.already++; continue; }
      card.note = note ? `${/[.!?…。]$/.test(note) ? note : note + "."} ${r.add}` : r.add;
      stat.applied++;
      changed = true;
    }
    if (changed) { backups.push({ id, payload: it.payload }); writes.push({ id, payload: np }); }
  }
  console.log(stat, "khối ghi:", writes.length);
  if (dry) console.log("DRY-RUN: chưa ghi.");
  else {
    writeFileSync(`${dir}/backup-${Date.now()}.json`, JSON.stringify(backups));
    let failed = 0;
    for (const w of writes) {
      for (let a = 1; a <= 4; a++) {
        try { await prisma.contentItem.update({ where: { id: w.id }, data: { payload: w.payload }, select: { id: true } }); break; }
        catch (e: any) { if (a === 4) { failed++; console.error("lỗi ghi", w.id); } else await new Promise((r) => setTimeout(r, 1500 * a)); }
      }
    }
    if (failed) console.log(`CÒN ${failed} khối chưa ghi — chạy lại script.`);
    console.log(`Đã ghi ${writes.length} khối; sao lưu trong ${dir}`);
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
