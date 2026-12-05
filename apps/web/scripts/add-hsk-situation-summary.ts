/**
 * Thêm "câu tóm tắt bằng tiếng Trung của tình huống" (kiểu HSK 4) vào mục Tình huống của từng bài khoá hsk-2,3,5..9-goc
 * (không đụng HSK 1 và HSK 4). Đoạn tiếng Việt cuối mục được nối thêm "Dưới đây là câu tóm tắt bằng tiếng Trung của tình huống này:"
 * rồi chèn ngay sau đó một đoạn chữ đậm gồm các vế {{chữ^pinyin}} nối bằng "，" và kết thúc bằng "。".
 * Dữ liệu vào do công cụ ngoài repo tạo và đã kiểm (số âm tiết, chữ ngoài trình độ):
 *   { "<khoá>|<chủ đề>|<bài>": { "bai": "<tiêu đề bài>", "phan": [ { "zh": "...", "py": "..." }, ... ] } }
 *   tsx scripts/add-hsk-situation-summary.ts <sum.json> <thư mục sao lưu> [--dry-run]
 * Idempotent (nhận biết bằng cụm "tóm tắt bằng tiếng Trung"). Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [sumFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!sumFile || !dir) throw new Error("Cần <sum.json> <thư mục sao lưu>");
const sums = JSON.parse(readFileSync(sumFile, "utf8")) as Record<string, { bai: string; phan: { zh: string; py: string }[] }>;

const BIG = (t: string) => `<span style="font-size:1.3em">${t}</span>`;
const P = `margin:.7rem 0;font-size:1.25rem;line-height:1.8`;
const INTRO = " Dưới đây là câu tóm tắt bằng tiếng Trung của tình huống này:";

function sentence(phan: { zh: string; py: string }[]): string {
  const clauses = phan.map((v) => `{{${BIG(v.zh)}^${v.py.trim()}}}`);
  return `<p style="${P}"><strong>${clauses.join(BIG("，"))}${BIG("。")}</strong></p>`;
}

/** Chèn vào html; trả null nếu mục Tình huống không có đoạn chữ. */
function insert(html: string, phan: { zh: string; py: string }[]): string | null {
  const a = html.indexOf('id="muc-tinh-huong"');
  if (a < 0) return null;
  const b = html.indexOf("<h2", a + 10);
  const end = b < 0 ? html.length : b;
  const seg = html.slice(a, end);
  const closeAt = seg.lastIndexOf("</p>");
  if (closeAt < 0) return null;
  const abs = a + closeAt;
  return html.slice(0, abs) + INTRO + "</p>" + sentence(phan) + html.slice(abs + 4);
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat = { lessons: 0, already: 0, badTitle: 0, noSection: 0, noKey: 0 };
  const courses = [...new Set(Object.keys(sums).map((k) => Number(k.split("|")[0])))];
  let sample = "";
  for (const n of courses) {
    if (n === 1 || n === 4) continue;
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: { lessons: { orderBy: { orderIndex: "asc" }, select: { title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } } } },
    });
    mods.forEach((m, mo) =>
      m.lessons.forEach((les, lo) => {
        const key = `${n}|${mo}|${lo}`;
        const s = sums[key];
        if (!s) return;
        if (s.bai !== les.title) { stat.badTitle++; console.error("tiêu đề lệch", key); return; }
        const items = les.contentItems.filter((it) => typeof (it.payload as any)?.html === "string");
        if (items.some((it) => (it.payload as any).html.includes("tóm tắt bằng tiếng Trung"))) { stat.already++; return; }
        const it = items.find((x) => (x.payload as any).html.includes('id="muc-tinh-huong"'));
        if (!it) { stat.noSection++; console.error("không có mục Tình huống", key); return; }
        const html = insert((it.payload as any).html, s.phan);
        if (html === null) { stat.noSection++; console.error("Tình huống không có đoạn chữ", key); return; }
        const np = JSON.parse(JSON.stringify(it.payload));
        np.html = html;
        backups.push({ id: it.id, key, payload: it.payload });
        writes.push({ id: it.id, payload: np });
        stat.lessons++;
        if (!sample) sample = `${key}: ${s.phan.map((v) => v.zh).join("，")}。`;
      }),
    );
  }
  console.log(stat, "khối ghi:", writes.length);
  console.log("mẫu:", sample);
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
