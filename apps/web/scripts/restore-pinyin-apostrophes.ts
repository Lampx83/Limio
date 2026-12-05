/**
 * Khôi phục dấu cách âm (') bị mất khi ghép phiên âm theo từ (ví dụ "dáàn" → "dá'àn", "nǚér" → "nǚ'ér") trong lượt thoại,
 * thẻ từ và câu ví dụ của hsk-1,2,3,5..9-goc (không đụng HSK 4, vốn đã có dấu). Bảng từ → dạng có dấu lấy từ danh sách từ chính thức.
 *   tsx scripts/restore-pinyin-apostrophes.ts <apos_map.json> <thư mục sao lưu> [--dry-run]
 * Idempotent. Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [mapFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!mapFile || !dir) throw new Error("Cần <apos_map.json> <thư mục sao lưu>");
const map = JSON.parse(readFileSync(mapFile, "utf8")) as Record<string, string>;

function fix(s: string): string {
  return s.replace(/[\p{L}]+/gu, (tok) => {
    const to = map[tok.toLowerCase()];
    if (!to) return tok;
    return tok[0] !== tok[0]!.toLowerCase() ? to[0]!.toUpperCase() + to.slice(1) : to;
  });
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  let n = 0;
  for (const c of [1, 2, 3, 5, 6, 7, 8, 9]) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${c}-goc` }, select: { id: true } });
    if (!course) continue;
    const items = await prisma.contentItem.findMany({ where: { lesson: { module: { courseId: course.id } } }, select: { id: true, payload: true } });
    for (const it of items) {
      const p: any = it.payload;
      if (!p || typeof p !== "object") continue;
      const np = JSON.parse(JSON.stringify(p));
      let changed = false;
      const upd = (o: any, f: string) => {
        if (typeof o?.[f] !== "string") return;
        const v = fix(o[f]);
        if (v !== o[f]) { o[f] = v; n++; changed = true; }
      };
      for (const t of np.turns ?? []) upd(t, "reading");
      for (const card of np.items ?? []) { upd(card, "reading"); upd(card, "exampleReading"); }
      if (changed) { backups.push({ id: it.id, course: c, payload: p }); writes.push({ id: it.id, payload: np }); }
    }
  }
  console.log(`chuỗi đổi ${n} | khối ghi ${writes.length}`);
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
