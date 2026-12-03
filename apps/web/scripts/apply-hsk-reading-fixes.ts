/**
 * Áp danh sách sửa cách đọc chữ đa âm (行 háng/xíng, 数 shǔ/shù, 种 zhòng/zhǒng…) do công cụ ngoài dò và duyệt.
 * fixes.json: [{ id, path: [...], old, new, sub }] — `id` là ContentItem, `path` là đường tới trường chuỗi trong payload.
 *   sub=false: giá trị hiện tại phải đúng bằng `old` thì mới thay bằng `new` (lượt thoại, thẻ từ);
 *   sub=true : thay mọi chỗ `old` (thẻ {{chữ^pinyin}}) trong chuỗi bằng `new`.
 * Idempotent (đã sửa rồi thì `old` không còn). Không đọc cột `type`.
 *   tsx scripts/apply-hsk-reading-fixes.ts <fixes.json> <thư mục sao lưu> [--dry-run]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [fixFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!fixFile || !dir) throw new Error("Cần <fixes.json> <thư mục sao lưu>");
type Fix = { id: string; path: (string | number)[]; old: string; new: string; sub: boolean };
const fixes = JSON.parse(readFileSync(fixFile, "utf8")) as Fix[];

async function main() {
  mkdirSync(dir!, { recursive: true });
  const byId = new Map<string, Fix[]>();
  for (const f of fixes) byId.set(f.id, [...(byId.get(f.id) ?? []), f]);
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat = { applied: 0, already: 0, mismatch: 0, missing: 0 };
  for (const [id, list] of byId) {
    const it = await prisma.contentItem.findUnique({ where: { id }, select: { id: true, payload: true } });
    if (!it) { stat.missing += list.length; continue; }
    const np = JSON.parse(JSON.stringify(it.payload));
    let changed = false;
    for (const f of list) {
      let o: any = np;
      for (const k of f.path.slice(0, -1)) o = o?.[k as any];
      const last = f.path[f.path.length - 1] as any;
      const cur = o?.[last];
      if (typeof cur !== "string") { stat.mismatch++; continue; }
      if (f.sub) {
        if (cur.includes(f.old)) { o[last] = cur.split(f.old).join(f.new); stat.applied++; changed = true; }
        else if (cur.includes(f.new)) stat.already++;
        else stat.mismatch++;
      } else {
        if (cur === f.old) { o[last] = f.new; stat.applied++; changed = true; }
        else if (cur === f.new) stat.already++;
        else { stat.mismatch++; console.error("lệch giá trị:", id, f.path.join("."), "→", cur.slice(0, 70)); }
      }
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
