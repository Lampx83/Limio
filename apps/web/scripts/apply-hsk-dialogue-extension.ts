/**
 * Kéo dài lời thoại các bài khoá hsk-N-goc: thêm MỘT câu nối tiếp vào cuối mỗi lượt thoại (câu gốc, phiên âm và bản dịch gốc giữ nguyên
 * ở đầu lượt, nên câu hỏi/đáp án và bảng câu mẫu dựa trên câu gốc vẫn đúng).
 * ext.json do công cụ ngoài tạo và đã kiểm (số âm tiết, chữ ngoài trình độ, phiên âm ghép từ):
 *   { "<khoá>|<chủ đề>|<bài>|<phần>": [ { "zh": "...", "reading": "...", "vi": "..." }, ... ] }   (một phần tử mỗi lượt, null = bỏ qua lượt đó)
 *   tsx scripts/apply-hsk-dialogue-extension.ts <ext.json> <thư mục sao lưu> [--dry-run]
 * Idempotent: lượt đã có câu thêm (text kết thúc bằng zh) thì bỏ qua. Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [extFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!extFile || !dir) throw new Error("Cần <ext.json> <thư mục sao lưu>");
const ext = JSON.parse(readFileSync(extFile, "utf8")) as Record<string, ({ zh: string; reading: string; vi: string } | null)[]>;

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat = { parts: 0, turns: 0, already: 0, missing: 0 };
  const courses = [...new Set(Object.keys(ext).map((k) => Number(k.split("|")[0])))];
  for (const n of courses) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: { lessons: { orderBy: { orderIndex: "asc" }, select: { title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } } } },
    });
    mods.forEach((m, mo) =>
      m.lessons.forEach((les, lo) => {
        if (!les.title.startsWith("Bài khoá")) return;
        let part = 0;
        for (const it of les.contentItems) {
          const p: any = it.payload;
          if (!Array.isArray(p?.turns)) continue;
          const key = `${n}|${mo}|${lo}|${part++}`;
          const e = ext[key];
          if (!e) continue;
          if (e.length !== p.turns.length) { stat.missing++; console.error("lệch số lượt:", key); continue; }
          const np = JSON.parse(JSON.stringify(p));
          let changed = false;
          np.turns.forEach((t: any, i: number) => {
            const x = e[i];
            if (!x) { stat.missing++; return; }
            if (String(t.text).endsWith(x.zh)) { stat.already++; return; }
            t.text = `${t.text}${x.zh}`;
            t.reading = `${t.reading ?? ""} ${x.reading}`.trim();
            t.translation = `${t.translation ?? ""} ${x.vi}`.trim();
            stat.turns++;
            changed = true;
          });
          if (changed) { stat.parts++; backups.push({ id: it.id, key, payload: p }); writes.push({ id: it.id, payload: np }); }
        }
      }),
    );
  }
  console.log(stat, "khối ghi:", writes.length);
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
