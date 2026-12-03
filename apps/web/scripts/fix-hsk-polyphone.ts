/**
 * Sửa cách đọc chữ đa âm sai (ví dụ 尤为 yóu wèi → yóu wéi, 颇为 pǒ wèi → pǒ wéi, 以大局为重 → dà jú wéi zhòng) bằng thay chuỗi chính xác
 * trên mọi trường chữ của payload (html, reading, text…) của hsk-1,2,3,5..9-goc (không đụng HSK 4).
 * rules.json do công cụ ngoài tạo và đã dò trên bản dump: mảng [[chuỗi cũ, chuỗi mới], ...] — chuỗi cũ đủ dài để không trúng nhầm chỗ khác.
 *   tsx scripts/fix-hsk-polyphone.ts <rules.json> <thư mục sao lưu> [--dry-run]
 * Idempotent (chuỗi cũ đã biến mất sau khi sửa). Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [rulesFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!rulesFile || !dir) throw new Error("Cần <rules.json> <thư mục sao lưu>");
const rules = JSON.parse(readFileSync(rulesFile, "utf8")) as [string, string][];

function walk(o: any, hits: number[]): any {
  if (typeof o === "string") {
    let s = o;
    rules.forEach(([a, b], i) => {
      if (s.includes(a)) { hits[i] += s.split(a).length - 1; s = s.split(a).join(b); }
    });
    return s;
  }
  if (Array.isArray(o)) return o.map((v) => walk(v, hits));
  if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v, hits)]));
  return o;
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const hits = rules.map(() => 0);
  for (const c of [1, 2, 3, 5, 6, 7, 8, 9]) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${c}-goc` }, select: { id: true } });
    if (!course) continue;
    const items = await prisma.contentItem.findMany({ where: { lesson: { module: { courseId: course.id } } }, select: { id: true, payload: true } });
    for (const it of items) {
      const p: any = it.payload;
      if (!p || typeof p !== "object") continue;
      const before = hits.reduce((a, b) => a + b, 0);
      const np = walk(p, hits);
      if (hits.reduce((a, b) => a + b, 0) !== before) { backups.push({ id: it.id, course: c, payload: p }); writes.push({ id: it.id, payload: np }); }
    }
  }
  console.log("số chỗ đổi theo luật:", hits.join(", "), "| khối ghi", writes.length);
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
