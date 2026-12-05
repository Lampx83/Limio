/**
 * Thêm mục "语法 · Ngữ pháp" (kiểu HSK 4) vào các bài khoá hsk-5..9-goc còn thiếu mục này (không đụng HSK 4).
 * Mục được chèn ngay trước mục "文化 · Văn hoá"; mục lục và số thứ tự/màu của các mục sau được đánh lại.
 * Dữ liệu vào do công cụ ngoài repo tạo và đã kiểm (số âm tiết, chữ ngoài trình độ, phiên âm ghép từ):
 *   { "<khoá>|<chủ đề>|<bài>": { "bai": "<tiêu đề bài>", "points": [ { title, cau_truc, cach_dung, bang_tu:[{tu,nghia}], cau_mau:[{zh,reading,vi}], bay } ] } }
 * Chữ Hán trong các trường văn bản nằm trong thẻ {{chữ^pinyin}}; **…** là chữ đậm.
 *   tsx scripts/add-hsk-grammar-sections.ts <gram.json> <thư mục sao lưu> [--dry-run]
 * Idempotent (nhận biết bằng id "muc-ngu-phap"). Không đọc cột `type`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "@feedbackme/db";

const [gramFile, dir] = [process.argv[2], process.argv[3]];
const dry = process.argv.includes("--dry-run");
if (!gramFile || !dir) throw new Error("Cần <gram.json> <thư mục sao lưu>");
type Point = { title: string; cau_truc: string; cach_dung: string; bang_tu: { tu: string; nghia: string }[]; cau_mau: { zh: string; reading: string; vi: string }[]; bay?: string | null };
const gram = JSON.parse(readFileSync(gramFile, "utf8")) as Record<string, { bai: string; points: Point[] }>;

// Bảng màu theo thứ tự mục (chu kỳ 5): xanh dương, tím, xanh ngọc, hổ phách, hồng.
const PAL = [
  { rgb: "59,130,246", text: "40,118,245" },
  { rgb: "139,92,246", text: "138,91,246" },
  { rgb: "13,148,136", text: "12,141,129" },
  { rgb: "217,150,40", text: "165,113,29" },
  { rgb: "219,90,140", text: "214,67,124" },
];
const PINK = PAL[4]!;

const escH = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const CJKP = /[，。、：；？！（）“”‘’《》…—]/g;
const BIG = (t: string) => `<span style="font-size:1.3em">${t}</span>`;
const TOKEN = /\{\{([^{}^]*)\^([^{}^]*)\}\}/g;

/** Văn bản có thẻ {{chữ^pinyin}} và **đậm** → html theo quy ước HSK 4. */
function mix(s: string): string {
  let out = "";
  let last = 0;
  const seg = (t: string) => escH(t).replace(CJKP, (c) => BIG(c));
  for (const m of s.matchAll(TOKEN)) {
    out += seg(s.slice(last, m.index));
    out += `{{${BIG(escH(m[1]!))}^${escH(m[2]!.trim())}}}`;
    last = m.index! + m[0].length;
  }
  out += seg(s.slice(last));
  return out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

const TH = `padding:.55rem .6rem;text-align:left;font-size:1rem;font-weight:600;background:rgba(${PINK.rgb},.10);border-bottom:2px solid rgba(${PINK.rgb},.35)`;
const TD = `padding:.55rem .6rem;border-bottom:1px solid rgba(127,127,127,0.32);font-size:1.25rem;line-height:1.7;vertical-align:top`;
const P = `margin:.7rem 0;font-size:1.25rem;line-height:1.8`;
const H3 = `font-size:1.42rem;margin:1.5rem 0 .4rem;scroll-margin-top:5rem;border-left:3px solid rgba(${PINK.rgb},.55);padding-left:.6rem;color:rgb(${PINK.text})`;
const aside = (rgb: string, icon: string, label: string, body: string) =>
  `<aside style="border-left:4px solid rgba(${rgb},.6);background:rgba(${rgb},.07);border-radius:0 .45rem .45rem 0;padding:.8rem 1rem;margin:1.1rem 0"><div style="font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:rgb(${rgb});margin:0 0 .3rem">${icon} ${label}</div><div style="font-size:1.25rem;line-height:1.8">${body}</div></aside>`;
const table = (heads: string[], rows: string[][]) =>
  `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin:.7rem 0"><thead><tr>${heads.map((h) => `<th style="${TH}">${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td style="${TD}">${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div>`;

function h2(id: string, ord: number, han: string, vi: string): string {
  const c = PAL[(ord - 1) % 5]!;
  return `<h2 id="${id}" style="font-size:1.7rem;margin:2.4rem 0 .9rem;scroll-margin-top:5rem;display:flex;align-items:center;gap:.65rem;padding-bottom:.45rem;border-bottom:2px solid rgba(${c.rgb},.38);color:rgb(${c.text})"><span style="display:inline-flex;align-items:center;justify-content:center;min-width:2rem;height:2rem;border-radius:.5rem;background:rgba(${c.rgb},.16);color:rgb(${c.text});font-size:1.1rem;font-weight:700;flex:none">${ord}</span><span>${BIG(han)} · ${vi}</span></h2>`;
}

function grammarHtml(ord: number, pts: Point[]): string {
  let out = h2("muc-ngu-phap", ord, "语法", "Ngữ pháp");
  pts.forEach((p, i) => {
    out += `<h3 id="muc-ngu-phap-${i + 1}" style="${H3}">${i + 1}. ${mix(p.title)}</h3>`;
    out += aside("59,130,246", "📌", "Ghi nhớ", `<strong>Cấu trúc</strong> ${mix(p.cau_truc)}`);
    out += `<p style="${P}"><strong>Cách dùng.</strong> ${mix(p.cach_dung)}</p>`;
    out += table(["Từ", "Nghĩa và cách dùng"], p.bang_tu.map((r) => [mix(r.tu), mix(r.nghia)]));
    out += table(["Câu", "Pinyin", "Nghĩa"], p.cau_mau.map((r) => [BIG(escH(r.zh)), escH(r.reading), escH(r.vi)]));
    if (p.bay) out += aside("217,150,40", "🚧", "Bẫy thường gặp", `<strong>Lỗi hay gặp với người Việt.</strong> ${mix(p.bay)}`);
  });
  return out;
}

const LI = /<li style="[^"]*"><span style="[^"]*">\d+<\/span><a href="#([^"]+)"[\s\S]*?<\/li>/g;

/** Mục lục: chèn mục Ngữ pháp trước Văn hoá, đánh lại số và màu cho mọi dòng. Trả null nếu cấu trúc lạ. */
function rebuildToc(html: string): { html: string; ord: number } | null {
  const navAt = html.indexOf('<nav aria-label="Mục lục bài học"');
  if (navAt < 0) return null;
  const olStart = html.indexOf("<ol", navAt);
  const olEnd = html.indexOf("</ol>", olStart);
  if (olStart < 0 || olEnd < 0) return null;
  const olOpenEnd = html.indexOf(">", olStart) + 1;
  const inner = html.slice(olOpenEnd, olEnd);
  const lis = [...inner.matchAll(LI)].map((m) => ({ id: m[1]!, html: m[0] }));
  if (!lis.length || lis.map((l) => l.html).join("") !== inner) return null;
  const vh = lis.findIndex((l) => l.id === "muc-van-hoa");
  if (vh < 0 || lis.some((l) => l.id === "muc-ngu-phap")) return null;
  const tmpl = lis[vh]!.html;
  const gli = tmpl.replace('href="#muc-van-hoa"', 'href="#muc-ngu-phap"').replace(/<a href="#muc-ngu-phap"[^>]*>[\s\S]*?<\/a>/, `<a href="#muc-ngu-phap" style="text-decoration:none">${BIG("语法")} · Ngữ pháp</a>`);
  lis.splice(vh, 0, { id: "muc-ngu-phap", html: gli });
  const recolored = lis.map((l, i) => {
    const c = PAL[i % 5]!;
    return l.html
      .replace(/background:rgba\(\d+,\d+,\d+,\.16\)/, `background:rgba(${c.rgb},.16)`)
      .replace(/color:rgb\(\d+,\d+,\d+\)/, `color:rgb(${c.text})`)
      .replace(/(flex:none">)\d+(<\/span>)/, `$1${i + 1}$2`);
  });
  return { html: html.slice(0, olOpenEnd) + recolored.join("") + html.slice(olEnd), ord: vh + 1 };
}

/** Các tiêu đề h2 số từ `from` trở đi: +1 và đổi màu theo thứ tự mới. */
function shiftH2(html: string, from: number): string {
  return html.replace(/(<h2 id="[^"]+" style="[^"]*?)border-bottom:2px solid rgba\(\d+,\d+,\d+,\.38\);color:rgb\(\d+,\d+,\d+\)("><span style="[^"]*?)background:rgba\(\d+,\d+,\d+,\.16\);color:rgb\(\d+,\d+,\d+\)(;[^"]*">)(\d+)(<\/span>)/g, (m, a, b, c, num, e) => {
    const n = Number(num);
    if (n < from) return m;
    const k = PAL[n % 5]!; // thứ tự mới = n + 1 → chỉ số (n+1-1) % 5
    return `${a}border-bottom:2px solid rgba(${k.rgb},.38);color:rgb(${k.text})${b}background:rgba(${k.rgb},.16);color:rgb(${k.text})${c}${n + 1}${e}`;
  });
}

async function main() {
  mkdirSync(dir!, { recursive: true });
  const backups: any[] = [];
  const writes: { id: string; payload: any }[] = [];
  const stat = { lessons: 0, points: 0, already: 0, badTitle: 0, noToc: 0, noVanHoa: 0, noKey: 0 };
  const courses = [...new Set(Object.keys(gram).map((k) => Number(k.split("|")[0])))];
  for (const n of courses) {
    if (n === 4) continue;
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
        const g = gram[key];
        if (!g) return;
        if (g.bai !== les.title) { stat.badTitle++; console.error("tiêu đề lệch", key, g.bai, "≠", les.title); return; }
        const htmlItems = les.contentItems.filter((it) => typeof (it.payload as any)?.html === "string");
        if (htmlItems.some((it) => (it.payload as any).html.includes('id="muc-ngu-phap"'))) { stat.already++; return; }
        const tocItem = htmlItems.find((it) => (it.payload as any).html.includes('<nav aria-label="Mục lục bài học"'));
        const vhItem = htmlItems.find((it) => (it.payload as any).html.includes('<h2 id="muc-van-hoa"'));
        if (!vhItem) { stat.noVanHoa++; console.error("không có mục Văn hoá", key); return; }
        if (!tocItem) { stat.noToc++; console.error("không có mục lục", key); return; }
        const toc = rebuildToc((tocItem.payload as any).html);
        if (!toc) { stat.noToc++; console.error("mục lục lạ", key); return; }
        const newPayloads = new Map<string, any>();
        const tp = JSON.parse(JSON.stringify(tocItem.payload));
        tp.html = toc.html;
        newPayloads.set(tocItem.id, tp);
        const vp = newPayloads.get(vhItem.id) ?? JSON.parse(JSON.stringify(vhItem.payload));
        let vhtml: string = vp.html;
        // các mục h2 từ Văn hoá trở đi (có thể nằm ở nhiều khối) được đánh lại; Văn hoá có số = toc.ord
        vp.html = vhtml; // placeholder để giữ tham chiếu
        const at = vhtml.indexOf('<h2 id="muc-van-hoa"');
        vhtml = vhtml.slice(0, at) + grammarHtml(toc.ord, g.points) + shiftH2(vhtml.slice(at), toc.ord);
        vp.html = vhtml;
        newPayloads.set(vhItem.id, vp);
        // các khối khác (ngoài khối Văn hoá) có h2 số ≥ toc.ord cũng phải đổi
        for (const it of htmlItems) {
          if (it.id === vhItem.id || it.id === tocItem.id) continue;
          const html: string = (it.payload as any).html;
          const sh = shiftH2(html, toc.ord);
          if (sh !== html && html.indexOf('<h2 id="muc-van-hoa"') < 0) {
            // chỉ đổi khi khối này nằm SAU khối Văn hoá
            if (les.contentItems.indexOf(it) > les.contentItems.indexOf(vhItem)) {
              const np = JSON.parse(JSON.stringify(it.payload));
              np.html = sh;
              newPayloads.set(it.id, np);
            }
          }
        }
        for (const [id, payload] of newPayloads) {
          const old = les.contentItems.find((x) => x.id === id)!;
          backups.push({ id, key, payload: old.payload });
          writes.push({ id, payload });
        }
        stat.lessons++;
        stat.points += g.points.length;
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
