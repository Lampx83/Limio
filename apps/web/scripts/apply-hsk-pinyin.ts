/**
 * Áp bản chuyển phiên âm kiểu HSK 4 (ghép theo từ, dấu câu ASCII, viết hoa đầu câu) cho lượt thoại, thẻ từ và câu ví dụ
 * của hsk-1..9-goc trừ HSK 4. Patch do công cụ ngoài repo tạo (khoá = "<chữ Hán>\u0001<phiên âm cũ>"), nên chỉ đổi đúng những
 * dòng còn nguyên phiên âm cũ; chạy lại không đổi thêm gì.
 *   tsx scripts/apply-hsk-pinyin.ts <patch.json> <thư mục sao lưu> [--dry-run]
 * Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [patchFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!patchFile || !dir) throw new Error("Cần <patch.json> <thư mục sao lưu>");
const patch = JSON.parse(readFileSync(patchFile, "utf8")) as { turns: Record<string, string>; term: Record<string, string>; ex: Record<string, string> };
const K = (a: string, b: string) => `${a}\u0001${b}`;

async function main() {
  mkdirSync(dir!, { recursive: true });
  const slugs = [1, 2, 3, 5, 6, 7, 8, 9].map((n) => `hsk-${n}-goc`);
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  let nt = 0, nc = 0, ne = 0;
  for (const slug of slugs) {
    const c = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
    if (!c) continue;
    const items = await prisma.contentItem.findMany({ where: { lesson: { module: { courseId: c.id } } }, select: { id: true, payload: true } });
    for (const it of items) {
      const p: any = it.payload;
      if (!p || typeof p !== "object") continue;
      let changed = false;
      const np = JSON.parse(JSON.stringify(p));
      for (const t of np.turns ?? []) {
        const n = patch.turns[K(t.text, t.reading ?? "")];
        if (n !== undefined) { t.reading = n; nt++; changed = true; }
      }
      for (const card of np.items ?? []) {
        const a = patch.term[K(card.term, card.reading ?? "")];
        if (a !== undefined) { card.reading = a; nc++; changed = true; }
        const b = patch.ex[K(card.example ?? "", card.exampleReading ?? "")];
        if (b !== undefined) { card.exampleReading = b; ne++; changed = true; }
      }
      if (changed) { backups.push({ id: it.id, slug, payload: p }); writes.push({ id: it.id, payload: np }); }
    }
  }
  console.log(`lượt thoại ${nt} | thẻ từ ${nc} | câu ví dụ ${ne} | khối ghi ${writes.length}`);
  if (dry) console.log("DRY-RUN: chưa ghi.");
  else {
    writeFileSync(`${dir}/backup-${Date.now()}.json`, JSON.stringify(backups));
    let failed = 0;
    for (const w of writes) {
      for (let a = 1; a <= 4; a++) {
        try { await prisma.contentItem.update({ where: { id: w.id }, data: { payload: w.payload }, select: { id: true } }); break; }
        catch (e: any) { if (a === 4) { failed++; console.error("lỗi ghi", w.id, String(e.message).split("\n").slice(-3).join(" ")); } else await new Promise((r) => setTimeout(r, 1500 * a)); }
      }
    }
    if (failed) console.log(`CÒN ${failed} khối chưa ghi — chạy lại script.`);
    console.log(`Đã ghi ${writes.length} khối; sao lưu trong ${dir}`);
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
