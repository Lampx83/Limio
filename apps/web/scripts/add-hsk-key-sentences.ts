/**
 * Thêm bảng "Câu mẫu với từ chủ động" (Câu / Pinyin / Nghĩa) vào từng bài khoá của hsk-2,3,5..9-goc (không đụng HSK 1 và HSK 4).
 * Câu lấy NGUYÊN từ lượt thoại của chính bài (chữ Hán, phiên âm, nghĩa đã có), chọn câu chứa từ chủ động theo roles.json,
 * nên không sinh thêm phiên âm hay bản dịch mới. Bảng đặt ở đầu khối chữ ngay sau khối thẻ từ (cuối mục "Từ mới").
 *   tsx scripts/add-hsk-key-sentences.ts <roles.json> <thư mục sao lưu> [--dry-run]
 * Idempotent (nhận biết bằng id "muc-cau-mau"). Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [rolesFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!rolesFile || !dir) throw new Error("Cần <roles.json> <thư mục sao lưu>");
const roles = JSON.parse(readFileSync(rolesFile, "utf8")) as Record<string, { title: string; active: string[] }>;
const COURSES = [2, 3, 5, 6, 7, 8, 9];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TH = `padding:.55rem .6rem;text-align:left;font-size:1rem;font-weight:600;background:rgba(217,150,40,.10);border-bottom:2px solid rgba(217,150,40,.35)`;
const TD = `padding:.55rem .6rem;border-bottom:1px solid rgba(127,127,127,0.32);font-size:1.25rem;line-height:1.7;vertical-align:top`;
const H3 = `font-size:1.42rem;margin:1.5rem 0 .4rem;scroll-margin-top:5rem;border-left:3px solid rgba(217,150,40,.55);padding-left:.6rem;color:rgb(165,113,29)`;
const P = `margin:.7rem 0;font-size:1.25rem;line-height:1.8`;

type Turn = { text?: string; reading?: string; translation?: string };

function pick(turns: Turn[], active: string[]): { t: Turn; w: string }[] {
  const cands = turns.filter((t) => {
    const x = (t.text ?? "").trim();
    const han = (x.match(/[一-鿿]/g) ?? []).length;
    return x && t.reading && t.translation && han >= 5 && han <= 26;
  });
  const chosen: { t: Turn; w: string }[] = [];
  const covered = new Set<string>();
  const used = new Set<Turn>();
  while (chosen.length < 5) {
    let best: { t: Turn; w: string; gain: number } | null = null;
    for (const t of cands) {
      if (used.has(t)) continue;
      const hits = active.filter((w) => (t.text ?? "").includes(w));
      const fresh = hits.filter((w) => !covered.has(w));
      if (!fresh.length) continue;
      const gain = fresh.length * 10 - Math.abs((t.text ?? "").length - 14);
      if (!best || gain > best.gain) best = { t, w: fresh.sort((a, b) => b.length - a.length)[0]!, gain };
    }
    if (!best) break;
    used.add(best.t);
    for (const w of active) if ((best.t.text ?? "").includes(w)) covered.add(w);
    chosen.push({ t: best.t, w: best.w });
  }
  return chosen;
}

function block(rows: { t: Turn; w: string }[]): string {
  const body = rows
    .map(({ t, w }) => {
      const x = (t.text ?? "").trim();
      const i = x.indexOf(w);
      const han = `<span style="font-size:1.3em">${esc(x.slice(0, i))}<strong>${esc(w)}</strong>${esc(x.slice(i + w.length))}</span>`;
      return `<tr><td style="${TD}">${han}</td><td style="${TD}">${esc((t.reading ?? "").trim())}</td><td style="${TD}">${esc((t.translation ?? "").trim())}</td></tr>`;
    })
    .join("");
  return (
    `<h3 id="muc-cau-mau" style="${H3}">Câu mẫu với từ chủ động</h3>` +
    `<p style="${P}">Các câu dưới đây lấy từ chính hội thoại của bài; mỗi câu có một từ chủ động (in đậm). Đọc to từng câu, rồi che cột phiên âm và nghĩa để thử nhớ lại.</p>` +
    `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin:.7rem 0"><thead><tr><th style="${TH}">Câu</th><th style="${TH}">Pinyin</th><th style="${TH}">Nghĩa</th></tr></thead><tbody>${body}</tbody></table></div>`
  );
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat = { lessons: 0, sentences: 0, noActive: 0, tooFew: 0, noNextHtml: 0, already: 0 };
  let sample = "";
  for (const n of COURSES) {
    const course = await prisma.course.findUnique({ where: { slug: `hsk-${n}-goc` }, select: { id: true } });
    if (!course) continue;
    const mods = await prisma.module.findMany({
      where: { courseId: course.id },
      orderBy: { orderIndex: "asc" },
      select: {
        lessons: {
          orderBy: { orderIndex: "asc" },
          select: { title: true, contentItems: { where: { isHidden: false }, orderBy: { orderIndex: "asc" }, select: { id: true, payload: true } } },
        },
      },
    });
    mods.forEach((m, mo) =>
      m.lessons.forEach((les, lo) => {
        const role = roles[`${n}|${mo}|${lo}`];
        if (!role || role.title !== les.title || !les.title.startsWith("Bài khoá")) return;
        const items = les.contentItems;
        const vi = items.findIndex((it) => Array.isArray((it.payload as any)?.items));
        if (vi < 0) return;
        const next = items[vi + 1];
        const np: any = next ? JSON.parse(JSON.stringify(next.payload)) : null;
        if (!np || typeof np.html !== "string") { stat.noNextHtml++; return; }
        if (np.html.includes('id="muc-cau-mau"')) { stat.already++; return; }
        if (!role.active.length) { stat.noActive++; return; }
        const turns: Turn[] = [];
        for (const it of items) if (Array.isArray((it.payload as any)?.turns)) turns.push(...(it.payload as any).turns);
        const rows = pick(turns, role.active);
        if (rows.length < 3) { stat.tooFew++; return; }
        np.html = block(rows) + np.html;
        stat.lessons++;
        stat.sentences += rows.length;
        if (!sample) sample = `${n}|${mo}|${lo} ${les.title}: ` + rows.map((r) => `${r.t.text} / ${r.t.reading} / ${r.t.translation}`).join(" ;; ");
        backups.push({ id: next!.id, key: `${n}|${mo}|${lo}`, payload: next!.payload });
        writes.push({ id: next!.id, payload: np });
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
